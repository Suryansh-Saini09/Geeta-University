import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  upsertSearchDocument,
  deleteSearchDocument,
  invalidateSearchCache,
} from "@/lib/search/searchRepository";
import { resolveCanonicalUrl } from "@/lib/search/urlResolver";
import { serverLogger } from "@/lib/security/logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Reads and trims the configured search webhook secret per request.
 * Returns null when neither SYNC_SECRET_TOKEN nor CMS_WEBHOOK_SECRET is configured.
 */
function getConfiguredSyncSecret(): string | null {
  const primary = process.env.SYNC_SECRET_TOKEN?.trim();
  if (primary) return primary;
  const fallbackEnv = process.env.CMS_WEBHOOK_SECRET?.trim();
  if (fallbackEnv) return fallbackEnv;
  return null;
}

/**
 * Extracts a token from `Authorization: Bearer <token>` or `x-sync-token`.
 */
function extractWebhookToken(request: NextRequest): string {
  const authHeader = request.headers.get("Authorization") || "";
  if (/^bearer\b/i.test(authHeader.trimStart())) {
    return authHeader.replace(/^\s*bearer\b\s*/i, "").trim();
  }
  return request.headers.get("x-sync-token")?.trim() || "";
}

/**
 * Validates incoming webhook credentials against the configured server secret
 * using constant-time byte comparison.
 */
function verifyWebhookToken(request: NextRequest, expectedSecret: string): boolean {
  const token = extractWebhookToken(request);
  if (!token) return false;

  const providedBuffer = Buffer.from(token, "utf8");
  const expectedBuffer = Buffer.from(expectedSecret, "utf8");
  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(providedBuffer, expectedBuffer);
}

function asObjectRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asNonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/**
 * POST /api/sync/search
 * Webhook handler for CMS lifecycle events (create, update, delete, publish, unpublish).
 * Supports direct payloads and standard CMS webhooks (Strapi, Sanity, WordPress).
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const configuredSecret = getConfiguredSyncSecret();
  if (!configuredSecret) {
    serverLogger.error(
      "Search sync webhook rejected: SYNC_SECRET_TOKEN/CMS_WEBHOOK_SECRET is not configured",
      new Error("Missing search sync webhook secret"),
      { module: "searchSync", action: "postWebhook" }
    );
    return NextResponse.json(
      {
        error: "Service Unavailable",
        message: "Search sync webhook is not configured.",
      },
      { status: 503 }
    );
  }

  // 1. Verify authentication
  if (!verifyWebhookToken(request, configuredSecret)) {
    return NextResponse.json(
      {
        error: "Unauthorized",
        message: "Invalid or missing Bearer token in Authorization header.",
      },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    const record = asObjectRecord(parsed);
    if (!record) {
      return NextResponse.json(
        { error: "Bad Request", message: "Request body must be a JSON object." },
        { status: 400 }
      );
    }
    body = record;
  } catch {
    return NextResponse.json(
      { error: "Bad Request", message: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  try {
    // Determine event action
    const rawAction = (
      asNonEmptyString(body.action) ||
      asNonEmptyString(body.event) ||
      ""
    ).toLowerCase();
    const isUpsert = [
      "create",
      "update",
      "publish",
      "entry.create",
      "entry.update",
      "entry.publish",
    ].includes(rawAction);

    const isDelete = [
      "delete",
      "unpublish",
      "entry.delete",
      "entry.unpublish",
    ].includes(rawAction);

    const isReindex = rawAction === "reindex";

    // ── CASE A: Full Re-index Trigger ──
    if (isReindex) {
      invalidateSearchCache();
      return NextResponse.json({
        success: true,
        action: "reindex_triggered",
        message: "Search cache invalidated. Run 'npm run search:reindex' for full DB recrawl.",
      });
    }

    // ── CASE B: Upsert / Publish Lifecycle Event ──
    if (isUpsert) {
      const data = asObjectRecord(body.document ?? body.entry ?? body.data);
      if (!data) {
        return NextResponse.json(
          { error: "Bad Request", message: "Missing document or entry in payload." },
          { status: 400 }
        );
      }

      const title =
        asNonEmptyString(data.title) ||
        asNonEmptyString(data.name) ||
        asNonEmptyString(data.heroTitle);
      const slug = asNonEmptyString(data.slug) || "";
      const rawHref =
        asNonEmptyString(data.href) ||
        (slug ? (slug.startsWith("/") ? slug : `/${slug}`) : undefined);

      if (!title || !rawHref) {
        return NextResponse.json(
          {
            error: "Bad Request",
            message: "Document must contain at least 'title' and 'href' or 'slug'.",
          },
          { status: 400 }
        );
      }

      const category =
        asNonEmptyString(data.category) || asNonEmptyString(body.model) || "General";
      const subcategory =
        asNonEmptyString(data.subcategory) || asNonEmptyString(data.type);
      const docId = asNonEmptyString(data.id);
      const resolution = resolveCanonicalUrl(rawHref, {
        category,
        subcategory,
        title,
        id: docId,
      });

      if (!resolution.valid) {
        return NextResponse.json(
          {
            error: "Bad Request",
            message: resolution.reason || "Invalid destination href for search document.",
          },
          { status: 400 }
        );
      }

      const href = resolution.canonicalUrl;
      const description =
        asNonEmptyString(data.description) ||
        asNonEmptyString(data.excerpt) ||
        asNonEmptyString(data.summary) ||
        asNonEmptyString(data.seoDescription) ||
        "";
      const content =
        typeof data.content === "string"
          ? data.content
          : JSON.stringify(data.content || data.body || data.sections || "");

      let tags: string[] = [];
      if (Array.isArray(data.tags)) {
        tags = data.tags.filter((t): t is string => typeof t === "string");
      } else if (Array.isArray(data.keywords)) {
        tags = data.keywords.filter((t): t is string => typeof t === "string");
      } else if (typeof data.tags === "string") {
        tags = data.tags.split(",").map((t) => t.trim()).filter(Boolean);
      }

      const upserted = await upsertSearchDocument({
        id: docId,
        title,
        slug,
        href,
        category,
        subcategory,
        description,
        content,
        tags,
      });

      return NextResponse.json({
        success: true,
        action: "upserted",
        documentId: upserted.id,
        href: upserted.href,
        title: upserted.title,
      });
    }

    // ── CASE C: Delete / Unpublish Lifecycle Event ──
    if (isDelete) {
      const data = asObjectRecord(body.document ?? body.entry ?? body.data) || body;
      const identifier =
        asNonEmptyString(data.id) ||
        asNonEmptyString(data.href) ||
        asNonEmptyString(data.slug);

      if (!identifier) {
        return NextResponse.json(
          {
            error: "Bad Request",
            message: "Missing 'id', 'href', or 'slug' identifier for deletion.",
          },
          { status: 400 }
        );
      }

      const deleted = await deleteSearchDocument(identifier);
      return NextResponse.json({
        success: deleted,
        action: "deleted",
        identifier,
      });
    }

    return NextResponse.json(
      {
        error: "Bad Request",
        message: `Unsupported action or event '${rawAction}'. Supported: create, update, publish, unpublish, delete, reindex.`,
      },
      { status: 400 }
    );
  } catch (err) {
    serverLogger.error("Search sync webhook processing failed", err, {
      module: "searchSync",
      action: "postWebhook",
    });
    return NextResponse.json(
      {
        error: "Internal Server Error",
        message: "Failed to process search sync request.",
      },
      { status: 500 }
    );
  }
}

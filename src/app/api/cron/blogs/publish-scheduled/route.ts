import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { serverLogger } from "@/lib/security/logger";
import { runPublishScheduledBlogs } from "@/server/services/blogScheduledPublish";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function verifyCronSecret(request: NextRequest, expectedSecret: string): boolean {
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : (request.headers.get("x-cron-secret") || "").trim();

  if (!token) return false;
  const a = Buffer.from(token, "utf8");
  const b = Buffer.from(expectedSecret, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * POST /api/cron/blogs/publish-scheduled
 * Protected by server-only `CRON_SECRET`.
 * Atomically transitions due `SCHEDULED` blog posts to `PUBLISHED`.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret) {
    serverLogger.error(
      "Scheduled blog cron rejected: CRON_SECRET is not configured",
      new Error("Missing CRON_SECRET"),
      { module: "blogCron", action: "publishScheduled" }
    );
    return NextResponse.json(
      { ok: false, error: "Scheduled publisher is not configured." },
      { status: 503 }
    );
  }

  if (!verifyCronSecret(request, configuredSecret)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized." },
      { status: 401 }
    );
  }

  try {
    const result = await runPublishScheduledBlogs(new Date());
    return NextResponse.json({ ok: true, ...result });
  } catch (error: unknown) {
    serverLogger.error("Scheduled blog publish job failed", error, {
      module: "blogCron",
      action: "publishScheduled",
    });
    return NextResponse.json(
      { ok: false, error: "Scheduled publish execution failed." },
      { status: 500 }
    );
  }
}

import {
  AuditAction,
  BlogPostStatus,
  type Prisma,
  type PrismaClient,
} from "@prisma/client";
import type { AdminSessionUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import {
  decodeBlogHtmlEntities,
  decodeOptionalBlogText,
} from "@/lib/blog/blogContent";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import { serverLogger } from "@/lib/security/logger";
import { prisma } from "@/server/db/client";
import { isMissingBlogSchemaError } from "@/server/services/adminBlogs";
import { recalculateBlogTermCounts } from "@/server/services/adminBlogEditor";
import { sanitizeAuditPayload } from "@/server/services/auditLogs";
import {
  blogCategorySaveSchema,
  blogTagMergeSchema,
  blogTagSaveSchema,
  type BlogCategorySaveInput,
  type BlogTagMergeInput,
  type BlogTagSaveInput,
} from "@/validations/blog";

export type BlogTaxonomyKind = "category" | "post_tag";

export interface AdminBlogTaxonomyRow {
  id: string;
  taxonomyType: BlogTaxonomyKind;
  termId: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  parentName: string | null;
  depth: number;
  seoTitle: string | null;
  seoDescription: string | null;
  wpTermId: number | null;
  wpTermTaxonomyId: number | null;
  totalPostCount: number;
  publishedPostCount: number;
  childCount: number;
  hasTermMeta: boolean;
  isFeaturedCategory: boolean;
}

export interface AdminBlogTaxonomyListResult {
  schemaReady: boolean;
  items: AdminBlogTaxonomyRow[];
  errorMessage?: string;
}

export interface BlogTaxonomyMutationResult {
  success: boolean;
  message?: string;
  error?: string;
  id?: string;
  affectedSlugs?: string[];
}

function sortCategoriesHierarchically(
  rows: AdminBlogTaxonomyRow[]
): AdminBlogTaxonomyRow[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const childrenMap = new Map<string | null, AdminBlogTaxonomyRow[]>();

  for (const row of rows) {
    const parentKey =
      row.parentId && row.parentId !== row.id && byId.has(row.parentId)
        ? row.parentId
        : null;
    const bucket = childrenMap.get(parentKey) ?? [];
    bucket.push(row);
    childrenMap.set(parentKey, bucket);
  }

  for (const bucket of childrenMap.values()) {
    bucket.sort((a, b) => a.name.localeCompare(b.name));
  }

  const ordered: AdminBlogTaxonomyRow[] = [];
  const visited = new Set<string>();

  function visit(parentKey: string | null, depth: number) {
    const list = childrenMap.get(parentKey) ?? [];
    for (const item of list) {
      if (visited.has(item.id)) continue;
      visited.add(item.id);
      ordered.push({ ...item, depth });
      visit(item.id, Math.min(depth + 1, 6));
    }
  }

  visit(null, 0);

  // Append any remaining detached cycles defensively
  for (const row of rows) {
    if (!visited.has(row.id)) {
      ordered.push({ ...row, depth: 0 });
    }
  }

  return ordered;
}

export async function listAdminBlogTaxonomies(params: {
  taxonomyType: BlogTaxonomyKind;
  query?: string;
}): Promise<AdminBlogTaxonomyListResult> {
  const taxonomyType = params.taxonomyType;
  const search = params.query?.trim().slice(0, 120) ?? "";

  try {
    const rows = await prisma.blogTermTaxonomy.findMany({
      where: {
        taxonomyType,
        ...(search
          ? {
              OR: [
                { term: { name: { contains: search } } },
                { term: { slug: { contains: search } } },
                { description: { contains: search } },
              ],
            }
          : {}),
      },
      orderBy: [{ term: { name: "asc" } }],
      select: {
        id: true,
        taxonomyType: true,
        termId: true,
        description: true,
        parentId: true,
        count: true,
        wpTermTaxonomyId: true,
        seoTitle: true,
        seoDescription: true,
        parent: {
          select: {
            id: true,
            term: { select: { name: true } },
          },
        },
        term: {
          select: {
            wpTermId: true,
            name: true,
            slug: true,
            _count: { select: { meta: true } },
          },
        },
        _count: {
          select: {
            posts: { where: { post: { postType: "post" } } },
            children: true,
            featuredInSetup: true,
          },
        },
      },
    });

    const publishedCounts =
      rows.length > 0
        ? await prisma.blogPostTaxonomy.groupBy({
            by: ["termTaxonomyId"],
            where: {
              termTaxonomyId: { in: rows.map((r) => r.id) },
              post: {
                postType: "post",
                status: BlogPostStatus.PUBLISHED,
              },
            },
            _count: { _all: true },
          })
        : [];

    const publishedByTermId = new Map(
      publishedCounts.map((entry) => [entry.termTaxonomyId, entry._count._all])
    );

    const mapped: AdminBlogTaxonomyRow[] = rows
      .filter((r) => Boolean(r.term))
      .map((r) => ({
        id: r.id,
        taxonomyType,
        termId: r.termId,
        name: decodeBlogHtmlEntities(r.term.name),
        slug: r.term.slug,
        description: decodeOptionalBlogText(r.description),
        parentId: r.parentId,
        parentName: r.parent?.term
          ? decodeBlogHtmlEntities(r.parent.term.name)
          : null,
        depth: 0,
        seoTitle: decodeOptionalBlogText(r.seoTitle),
        seoDescription: decodeOptionalBlogText(r.seoDescription),
        wpTermId: r.term.wpTermId,
        wpTermTaxonomyId: r.wpTermTaxonomyId,
        totalPostCount: r._count.posts,
        publishedPostCount: publishedByTermId.get(r.id) ?? 0,
        childCount: r._count.children,
        hasTermMeta: r.term._count.meta > 0,
        isFeaturedCategory: r._count.featuredInSetup > 0,
      }));

    return {
      schemaReady: true,
      items:
        taxonomyType === "category" && !search
          ? sortCategoriesHierarchically(mapped)
          : mapped,
    };
  } catch (error: unknown) {
    if (isMissingBlogSchemaError(error)) {
      return { schemaReady: false, items: [] };
    }
    serverLogger.error("Failed to list blog taxonomies", error, {
      module: "adminBlogTaxonomies",
      action: "listTaxonomies",
      taxonomyType,
    });
    return {
      schemaReady: true,
      items: [],
      errorMessage: "Unable to load taxonomy records right now.",
    };
  }
}

async function ensureTaxonomyDefinition(
  tx: Prisma.TransactionClient,
  taxonomyType: BlogTaxonomyKind
) {
  const existing = await tx.blogTaxonomy.findUnique({
    where: { key: taxonomyType },
    select: { id: true },
  });
  if (existing) return existing;

  return tx.blogTaxonomy.create({
    data: {
      key: taxonomyType,
      label: taxonomyType === "category" ? "Categories" : "Tags",
      hierarchical: taxonomyType === "category",
      isPublic: true,
    },
    select: { id: true },
  });
}

async function assertNoParentCycle(
  tx: Prisma.TransactionClient,
  categoryId: string,
  proposedParentId: string
): Promise<void> {
  if (proposedParentId === categoryId) {
    throw new Error("A category cannot be its own parent.");
  }

  let cursorId: string | null = proposedParentId;
  const visited = new Set<string>([categoryId]);
  let hops = 0;

  while (cursorId && hops < 64) {
    if (visited.has(cursorId)) {
      throw new Error("Category hierarchy cannot contain circular parent links.");
    }
    visited.add(cursorId);

    const parentRow: { id: string; taxonomyType: string; parentId: string | null } | null =
      await tx.blogTermTaxonomy.findUnique({
        where: { id: cursorId },
        select: { id: true, taxonomyType: true, parentId: true },
      });

    if (!parentRow || parentRow.taxonomyType !== "category") {
      throw new Error("Selected parent category was not found.");
    }

    cursorId = parentRow.parentId;
    hops += 1;
  }
}

export async function executeSaveBlogTaxonomyTerm(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "role">,
  taxonomyType: BlogTaxonomyKind,
  rawInput: BlogCategorySaveInput | BlogTagSaveInput
): Promise<BlogTaxonomyMutationResult> {
  try {
    if (!hasPermission(user.role, "manageContent")) {
      return {
        success: false,
        error: "Forbidden: missing content management permission.",
      };
    }

    const parsed =
      taxonomyType === "category"
        ? blogCategorySaveSchema.safeParse(rawInput)
        : blogTagSaveSchema.safeParse(rawInput);

    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Please check the form fields.",
      };
    }

    const input = parsed.data;
    const parentId: string | null =
      taxonomyType === "category"
        ? ((input as BlogCategorySaveInput).parentId ?? null)
        : null;

    const entityType =
      taxonomyType === "category" ? "BlogCategory" : "BlogTag";
    const entityLabel = taxonomyType === "category" ? "Category" : "Tag";

    const txResult = await db.$transaction(async (tx) => {
      const slugConflict = await tx.blogTermTaxonomy.findFirst({
        where: {
          taxonomyType,
          term: { slug: input.slug },
          ...(input.id ? { id: { not: input.id } } : {}),
        },
        select: { id: true },
      });

      if (slugConflict) {
        throw new Error("This URL slug is already in use.");
      }

      if (parentId) {
        if (input.id) {
          await assertNoParentCycle(tx, input.id, parentId);
        } else {
          const parentExists = await tx.blogTermTaxonomy.findUnique({
            where: { id: parentId },
            select: { id: true, taxonomyType: true },
          });
          if (!parentExists || parentExists.taxonomyType !== "category") {
            throw new Error("Selected parent category was not found.");
          }
        }
      }

      if (!input.id) {
        const taxonomyDef = await ensureTaxonomyDefinition(tx, taxonomyType);
        const createdTerm = await tx.blogTerm.create({
          data: {
            name: input.name,
            slug: input.slug,
          },
        });

        const createdTax = await tx.blogTermTaxonomy.create({
          data: {
            taxonomyId: taxonomyDef.id,
            termId: createdTerm.id,
            taxonomyType,
            description: input.description,
            parentId,
            seoTitle: input.seoTitle,
            seoDescription: input.seoDescription,
            count: 0,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: AuditAction.CREATE,
            entityType,
            entityId: createdTax.id,
            after: sanitizeAuditPayload({
              name: input.name,
              slug: input.slug,
              parentId,
            }) as Prisma.InputJsonValue,
          },
        });

        return {
          id: createdTax.id,
          affectedSlugs: [input.slug],
          message: `${entityLabel} "${input.name}" created successfully.`,
        };
      }

      const existing = await tx.blogTermTaxonomy.findUnique({
        where: { id: input.id },
        include: {
          term: {
            include: {
              _count: { select: { termTaxonomies: true } },
            },
          },
        },
      });

      if (!existing || existing.taxonomyType !== taxonomyType) {
        throw new Error(`Selected ${entityLabel.toLowerCase()} was not found.`);
      }

      let nextTermId = existing.termId;
      const termChanged =
        existing.term.name !== input.name || existing.term.slug !== input.slug;

      if (termChanged) {
        // Protect sibling taxonomies (e.g., WP term shared by category & post_tag)
        if (existing.term._count.termTaxonomies > 1) {
          const isolatedTerm = await tx.blogTerm.create({
            data: {
              name: input.name,
              slug: input.slug,
            },
          });
          nextTermId = isolatedTerm.id;
        } else {
          await tx.blogTerm.update({
            where: { id: existing.termId },
            data: {
              name: input.name,
              slug: input.slug,
            },
          });
        }
      }

      const updated = await tx.blogTermTaxonomy.update({
        where: { id: existing.id },
        data: {
          termId: nextTermId,
          description: input.description,
          parentId,
          seoTitle: input.seoTitle,
          seoDescription: input.seoDescription,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: AuditAction.UPDATE,
          entityType,
          entityId: updated.id,
          before: sanitizeAuditPayload({
            name: existing.term.name,
            slug: existing.term.slug,
            parentId: existing.parentId,
            seoTitle: existing.seoTitle,
          }) as Prisma.InputJsonValue,
          after: sanitizeAuditPayload({
            name: input.name,
            slug: input.slug,
            parentId,
            seoTitle: input.seoTitle,
          }) as Prisma.InputJsonValue,
        },
      });

      return {
        id: updated.id,
        affectedSlugs: Array.from(new Set([existing.term.slug, input.slug])),
        message: `${entityLabel} "${input.name}" updated successfully.`,
      };
    });

    return {
      success: true,
      id: txResult.id,
      affectedSlugs: txResult.affectedSlugs,
      message: txResult.message,
    };
  } catch (error: unknown) {
    const rawMsg = error instanceof Error ? error.message : "";
    if (
      rawMsg.includes("cannot be its own parent") ||
      rawMsg.includes("circular parent") ||
      rawMsg.includes("Selected parent category")
    ) {
      return { success: false, error: rawMsg };
    }
    return {
      success: false,
      error: sanitizeErrorMessage(
        error,
        `Could not save ${taxonomyType === "category" ? "category" : "tag"}.`
      ),
    };
  }
}

export async function executeMergeBlogTags(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "role">,
  rawInput: BlogTagMergeInput
): Promise<BlogTaxonomyMutationResult> {
  try {
    if (!hasPermission(user.role, "deleteContent")) {
      return {
        success: false,
        error: "Forbidden: merging tags requires ADMIN or SUPER_ADMIN permissions.",
      };
    }

    const parsed = blogTagMergeSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid merge selection.",
      };
    }

    const { sourceId, targetId } = parsed.data;

    const txResult = await db.$transaction(async (tx) => {
      const [source, target] = await Promise.all([
        tx.blogTermTaxonomy.findUnique({
          where: { id: sourceId },
          include: {
            term: {
              include: {
                _count: { select: { termTaxonomies: true, meta: true } },
              },
            },
          },
        }),
        tx.blogTermTaxonomy.findUnique({
          where: { id: targetId },
          include: { term: true },
        }),
      ]);

      if (!source || source.taxonomyType !== "post_tag") {
        throw new Error("Source tag was not found.");
      }
      if (!target || target.taxonomyType !== "post_tag") {
        throw new Error("Target tag was not found.");
      }

      const [sourceLinks, targetLinks] = await Promise.all([
        tx.blogPostTaxonomy.findMany({
          where: { termTaxonomyId: source.id },
          select: { postId: true, termOrder: true },
        }),
        tx.blogPostTaxonomy.findMany({
          where: { termTaxonomyId: target.id },
          select: { postId: true },
        }),
      ]);

      const existingTargetPostIds = new Set(targetLinks.map((l) => l.postId));
      const linksToCreate = sourceLinks
        .filter((l) => !existingTargetPostIds.has(l.postId))
        .map((l) => ({
          postId: l.postId,
          termTaxonomyId: target.id,
          termOrder: l.termOrder,
          isPrimary: false,
        }));

      if (linksToCreate.length > 0) {
        await tx.blogPostTaxonomy.createMany({
          data: linksToCreate,
          skipDuplicates: true,
        });
      }

      await tx.blogPostTaxonomy.deleteMany({
        where: { termTaxonomyId: source.id },
      });

      await recalculateBlogTermCounts(tx, [target.id]);

      await tx.blogTermTaxonomy.delete({
        where: { id: source.id },
      });

      if (
        source.term._count.termTaxonomies <= 1 &&
        source.term._count.meta === 0 &&
        !source.term.wpTermId
      ) {
        await tx.blogTerm.delete({ where: { id: source.termId } });
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: AuditAction.UPDATE,
          entityType: "BlogTag",
          entityId: target.id,
          before: sanitizeAuditPayload({
            mergedSourceId: source.id,
            mergedSourceSlug: source.term.slug,
            movedPosts: sourceLinks.length,
          }) as Prisma.InputJsonValue,
          after: sanitizeAuditPayload({
            targetId: target.id,
            targetSlug: target.term.slug,
            newlyLinkedPosts: linksToCreate.length,
          }) as Prisma.InputJsonValue,
        },
      });

      return {
        affectedSlugs: Array.from(new Set([source.term.slug, target.term.slug])),
        message: `Merged tag "${source.term.name}" into "${target.term.name}" (${sourceLinks.length} post assignment(s) processed).`,
      };
    });

    return {
      success: true,
      affectedSlugs: txResult.affectedSlugs,
      message: txResult.message,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not merge selected tags."),
    };
  }
}

export async function executeDeleteBlogTaxonomyTerm(
  db: Pick<PrismaClient, "$transaction">,
  user: Pick<AdminSessionUser, "id" | "role">,
  taxonomyType: BlogTaxonomyKind,
  id: string
): Promise<BlogTaxonomyMutationResult> {
  try {
    if (!hasPermission(user.role, "deleteContent")) {
      return {
        success: false,
        error: "Forbidden: deleting taxonomy terms requires ADMIN or SUPER_ADMIN permissions.",
      };
    }

    const entityType =
      taxonomyType === "category" ? "BlogCategory" : "BlogTag";
    const label = taxonomyType === "category" ? "category" : "tag";

    const result = await db.$transaction(async (tx) => {
      const existing = await tx.blogTermTaxonomy.findUnique({
        where: { id },
        include: {
          term: {
            include: {
              _count: { select: { termTaxonomies: true, meta: true } },
            },
          },
          _count: {
            select: {
              posts: true,
              children: true,
              featuredInSetup: true,
            },
          },
        },
      });

      if (!existing || existing.taxonomyType !== taxonomyType) {
        return {
          success: false as const,
          error: `Selected ${label} was not found.`,
        };
      }

      if (existing._count.children > 0) {
        return {
          success: false as const,
          error:
            "This category still has child categories. Reassign or remove child categories first.",
        };
      }

      if (existing._count.posts > 0) {
        return {
          success: false as const,
          error:
            taxonomyType === "post_tag"
              ? `This tag is still linked to ${existing._count.posts} post(s). Merge it into another tag or detach posts first.`
              : `This category is still linked to ${existing._count.posts} post(s). Reassign or remove posts from this category first.`,
        };
      }

      if (existing.term._count.meta > 0 || existing.term.wpTermId !== null) {
        return {
          success: false as const,
          error: `Migrated WordPress ${label} records and term metadata are preserved and cannot be deleted directly.`,
        };
      }

      if (existing._count.featuredInSetup > 0) {
        await tx.blogSettings.updateMany({
          where: { featuredCategoryId: existing.id },
          data: { featuredCategoryId: null },
        });
      }

      await tx.blogTermTaxonomy.delete({ where: { id: existing.id } });

      if (existing.term._count.termTaxonomies <= 1) {
        await tx.blogTerm.delete({ where: { id: existing.termId } });
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: AuditAction.DELETE,
          entityType,
          entityId: existing.id,
          before: sanitizeAuditPayload({
            name: existing.term.name,
            slug: existing.term.slug,
          }) as Prisma.InputJsonValue,
        },
      });

      return {
        success: true as const,
        affectedSlugs: [existing.term.slug],
        message: `${taxonomyType === "category" ? "Category" : "Tag"} "${existing.term.name}" deleted.`,
      };
    });

    return result;
  } catch (error: unknown) {
    return {
      success: false,
      error: sanitizeErrorMessage(
        error,
        `Could not delete ${taxonomyType === "category" ? "category" : "tag"}.`
      ),
    };
  }
}

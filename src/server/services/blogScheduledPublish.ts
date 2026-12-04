if (typeof window !== "undefined") {
  throw new Error("This module can only be executed on the server.");
}

import { revalidatePath } from "next/cache";
import { AuditAction, BlogPostStatus, type PrismaClient } from "@prisma/client";
import { prisma } from "@/server/db/client";
import { CACHE_TAGS, invalidateCacheTag } from "@/server/cache/tags";
import { recalculateBlogTermCounts } from "@/server/services/adminBlogEditor";
import { syncBlogPostToSearchIndex } from "@/server/services/blogSearchSync";

/**
 * Core idempotent scheduled-publishing processor.
 * Exported from a server service module (rather than a Next.js App Router route file)
 * so Next.js route export validation stays clean and isolated tests can invoke it directly.
 */
export async function runPublishScheduledBlogs(
  now = new Date(),
  db: Pick<PrismaClient, "blogPost" | "$transaction"> = prisma
): Promise<{
  checkedAt: string;
  publishedCount: number;
  publishedSlugs: string[];
  searchSyncedCount: number;
  searchSyncFailedIds: string[];
}> {
  const duePosts = await db.blogPost.findMany({
    where: {
      postType: "post",
      status: BlogPostStatus.SCHEDULED,
      scheduledFor: { not: null, lte: now },
    },
    select: {
      id: true,
      slug: true,
      title: true,
      scheduledFor: true,
      taxonomies: { select: { termTaxonomyId: true } },
    },
    orderBy: [{ scheduledFor: "asc" }],
    take: 100,
  });

  const publishedSlugs: string[] = [];
  const affectedCategoryTags = new Set<string>();
  let searchSyncedCount = 0;
  const searchSyncFailedIds: string[] = [];

  for (const post of duePosts) {
    const effectivePublishedAt = post.scheduledFor ?? now;

    const promoted = await db.$transaction(async (tx) => {
      const result = await tx.blogPost.updateMany({
        where: {
          id: post.id,
          status: BlogPostStatus.SCHEDULED,
          scheduledFor: { not: null, lte: now },
        },
        data: {
          status: BlogPostStatus.PUBLISHED,
          publishedAt: effectivePublishedAt,
        },
      });

      if (result.count !== 1) {
        return false;
      }

      const termIds = post.taxonomies.map((t) => t.termTaxonomyId);
      if (termIds.length > 0) {
        await recalculateBlogTermCounts(tx, termIds);
      }

      await tx.auditLog.create({
        data: {
          actorId: null,
          action: AuditAction.PUBLISH,
          entityType: "BlogPost",
          entityId: post.id,
          before: {
            status: BlogPostStatus.SCHEDULED,
            scheduledFor: post.scheduledFor,
          },
          after: {
            trigger: "cron:publish-scheduled",
            status: BlogPostStatus.PUBLISHED,
            publishedAt: effectivePublishedAt,
            slug: post.slug,
          },
        },
      });

      return true;
    });

    if (promoted) {
      publishedSlugs.push(post.slug);
      affectedCategoryTags.add(CACHE_TAGS.blogPost(post.slug));

      const syncRes = await syncBlogPostToSearchIndex(db, {
        postId: post.id,
        operation: "schedule_publish",
        now,
      });
      if (syncRes.ok) {
        searchSyncedCount++;
      } else {
        searchSyncFailedIds.push(post.id);
      }
    }
  }

  if (publishedSlugs.length > 0) {
    invalidateCacheTag(
      CACHE_TAGS.blogPostsList,
      CACHE_TAGS.blogCategories,
      CACHE_TAGS.blogSettings,
      ...Array.from(affectedCategoryTags)
    );
    try {
      revalidatePath("/admin/blogs");
      revalidatePath("/blog");
      revalidatePath("/sitemap.xml");
      for (const slug of publishedSlugs) {
        revalidatePath(`/blog/${slug}`);
      }
    } catch {
      // Safe no-op outside Next.js request lifecycle (e.g. offline unit tests)
    }
  }

  return {
    checkedAt: now.toISOString(),
    publishedCount: publishedSlugs.length,
    publishedSlugs,
    searchSyncedCount,
    searchSyncFailedIds,
  };
}

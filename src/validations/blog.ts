import { BlogCommentStatus, BlogPostStatus } from "@prisma/client";
import { z } from "zod";
import { sanitizeBlogFragmentHtml } from "@/lib/security/blogHtmlSanitizer";

export const BLOG_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidSafeBlogHttpOrRelativeUrl(
  val: string | null | undefined
): boolean {
  if (!val || typeof val !== "string") return true;
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (
    /[\x00-\x1f\x7f\\]/.test(trimmed) ||
    trimmed.startsWith("//") ||
    /\s/.test(trimmed)
  ) {
    return false;
  }
  if (trimmed.startsWith("/")) {
    return !trimmed.includes("..");
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const optionalTrimmedString = (maxLength: number) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() || null : v === undefined ? null : v),
    z.string().max(maxLength).nullable()
  );

const optionalSafeUrlString = (maxLength: number, label: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() || null : v === undefined ? null : v),
    z
      .string()
      .max(maxLength)
      .refine((s) => isValidSafeBlogHttpOrRelativeUrl(s), {
        message: `${label} must be a valid relative path (/...) or http(s) URL.`,
      })
      .nullable()
  );

export const blogFaqItemSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "FAQ question must be at least 3 characters.")
    .max(500, "FAQ question is too long."),
  answerHtml: z
    .string()
    .trim()
    .min(1, "FAQ answer cannot be empty.")
    .max(5000, "FAQ answer is too long."),
});

export type BlogFaqInput = z.infer<typeof blogFaqItemSchema>;

export const blogPostSaveSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Blog title must be at least 2 characters.")
      .max(512, "Blog title cannot exceed 512 characters."),
    slug: z
      .string()
      .trim()
      .min(2, "URL slug must be at least 2 characters.")
      .max(255, "URL slug cannot exceed 255 characters.")
      .regex(
        BLOG_SLUG_REGEX,
        "URL slug may contain only lowercase letters, numbers, and single hyphens."
      ),
    excerpt: optionalTrimmedString(5000),
    contentHtml: z.string().max(2_000_000, "Blog content exceeds maximum size."),
    contentDirty: z.boolean().default(true),
    status: z.nativeEnum(BlogPostStatus),
    commentStatus: z.enum(["open", "closed"]).optional().nullable(),
    authorId: optionalTrimmedString(64),
    featuredMediaId: optionalTrimmedString(64),
    featuredImageAlt: optionalTrimmedString(1000),
    featuredImageCaption: optionalTrimmedString(1000),
    publishedAt: z.string().trim().optional().nullable(),
    scheduledFor: z.string().trim().optional().nullable(),
    categoryIds: z.array(z.string().trim().min(1).max(64)).max(50).default([]),
    primaryCategoryId: optionalTrimmedString(64),
    tagIds: z.array(z.string().trim().min(1).max(64)).max(100).default([]),
    seoTitle: optionalTrimmedString(512),
    seoDescription: optionalTrimmedString(2000),
    canonicalUrl: optionalSafeUrlString(512, "Canonical URL"),
    noIndex: z.boolean().default(false),
    noFollow: z.boolean().default(false),
    ogTitle: optionalTrimmedString(512),
    ogDescription: optionalTrimmedString(2000),
    ogImageUrl: optionalSafeUrlString(512, "Open Graph image URL"),
    twitterTitle: optionalTrimmedString(512),
    twitterDescription: optionalTrimmedString(2000),
    twitterImageUrl: optionalSafeUrlString(512, "Twitter image URL"),
    twitterCard: z
      .enum(["summary_large_image", "summary"])
      .optional()
      .nullable(),
    faqs: z.array(blogFaqItemSchema).max(50).optional(),
    revisionNote: optionalTrimmedString(512),
  })
  .superRefine((data, ctx) => {
    if (data.contentDirty && data.contentHtml.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contentHtml"],
        message: "Blog content cannot be empty.",
      });
    }

    if (data.status === BlogPostStatus.SCHEDULED) {
      if (!data.scheduledFor) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["scheduledFor"],
          message: "Scheduled date and time are required when status is SCHEDULED.",
        });
      } else {
        const parsed = new Date(data.scheduledFor);
        if (Number.isNaN(parsed.getTime())) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["scheduledFor"],
            message: "Invalid scheduled publication date.",
          });
        }
      }
    }

    if (data.publishedAt) {
      const parsedPub = new Date(data.publishedAt);
      if (Number.isNaN(parsedPub.getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["publishedAt"],
          message: "Invalid publication date.",
        });
      }
    }
  });

export type BlogPostSaveInput = z.infer<typeof blogPostSaveSchema>;

export const blogStatusTransitionSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    targetStatus: z.nativeEnum(BlogPostStatus),
    scheduledFor: z.string().trim().optional().nullable(),
    expectedUpdatedAt: z.string().trim().min(1, "Concurrency token is required."),
  })
  .superRefine((data, ctx) => {
    if (data.targetStatus === BlogPostStatus.SCHEDULED) {
      if (!data.scheduledFor || Number.isNaN(new Date(data.scheduledFor).getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["scheduledFor"],
          message: "A valid scheduled date/time is required to schedule a post.",
        });
      }
    }
  });

export const BLOG_ALLOWED_STATUS_TRANSITIONS: Record<
  BlogPostStatus,
  ReadonlyArray<BlogPostStatus>
> = {
  DRAFT: [
    BlogPostStatus.DRAFT,
    BlogPostStatus.PENDING_REVIEW,
    BlogPostStatus.SCHEDULED,
    BlogPostStatus.PUBLISHED,
    BlogPostStatus.PRIVATE,
    BlogPostStatus.ARCHIVED,
    BlogPostStatus.TRASHED,
  ],
  PENDING_REVIEW: [
    BlogPostStatus.PENDING_REVIEW,
    BlogPostStatus.DRAFT,
    BlogPostStatus.SCHEDULED,
    BlogPostStatus.PUBLISHED,
    BlogPostStatus.ARCHIVED,
    BlogPostStatus.TRASHED,
  ],
  SCHEDULED: [
    BlogPostStatus.SCHEDULED,
    BlogPostStatus.DRAFT,
    BlogPostStatus.PUBLISHED,
    BlogPostStatus.ARCHIVED,
    BlogPostStatus.TRASHED,
  ],
  PUBLISHED: [
    BlogPostStatus.PUBLISHED,
    BlogPostStatus.DRAFT,
    BlogPostStatus.ARCHIVED,
    BlogPostStatus.TRASHED,
  ],
  PRIVATE: [
    BlogPostStatus.PRIVATE,
    BlogPostStatus.DRAFT,
    BlogPostStatus.PUBLISHED,
    BlogPostStatus.ARCHIVED,
    BlogPostStatus.TRASHED,
  ],
  ARCHIVED: [
    BlogPostStatus.ARCHIVED,
    BlogPostStatus.DRAFT,
    BlogPostStatus.TRASHED,
  ],
  TRASHED: [
    BlogPostStatus.TRASHED,
    BlogPostStatus.DRAFT,
    BlogPostStatus.ARCHIVED,
  ],
};

/**
 * Serializes validated FAQ items into the `FAQPage` JSON-LD structure expected by
 * `extractValidBlogFaqs()` in `src/lib/blog/blogContent.ts`.
 */
export function buildFaqStructuredData(
  faqs: BlogFaqInput[] | undefined,
  existingStructuredData: unknown
): Record<string, unknown> | null {
  if (!faqs) {
    if (
      existingStructuredData &&
      typeof existingStructuredData === "object" &&
      !Array.isArray(existingStructuredData)
    ) {
      return existingStructuredData as Record<string, unknown>;
    }
    return null;
  }

  const sanitizedFaqs = faqs
    .map((item) => ({
      question: item.question.trim(),
      answerHtml: sanitizeBlogFragmentHtml(item.answerHtml),
    }))
    .filter((item) => item.question.length > 0 && item.answerHtml.trim().length > 0);

  if (sanitizedFaqs.length === 0) {
    if (
      existingStructuredData &&
      typeof existingStructuredData === "object" &&
      !Array.isArray(existingStructuredData) &&
      (existingStructuredData as Record<string, unknown>)["@type"] !== "FAQPage"
    ) {
      return existingStructuredData as Record<string, unknown>;
    }
    return null;
  }

  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: sanitizedFaqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answerHtml,
      },
    })),
  };
}

const taxonomyTermBaseSchema = z.object({
  id: optionalTrimmedString(64).optional(),
  name: z
    .string()
    .trim()
    .min(1, "Name is required.")
    .max(191, "Name cannot exceed 191 characters."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "URL slug is required.")
    .max(191, "URL slug cannot exceed 191 characters.")
    .regex(
      BLOG_SLUG_REGEX,
      "URL slug may contain only lowercase letters, numbers, and single hyphens."
    ),
  description: optionalTrimmedString(2000),
  seoTitle: optionalTrimmedString(512),
  seoDescription: optionalTrimmedString(1000),
});

export const blogCategorySaveSchema = taxonomyTermBaseSchema.extend({
  parentId: optionalTrimmedString(64),
});

export type BlogCategorySaveInput = z.infer<typeof blogCategorySaveSchema>;

export const blogTagSaveSchema = taxonomyTermBaseSchema;

export type BlogTagSaveInput = z.infer<typeof blogTagSaveSchema>;

export const blogTagMergeSchema = z
  .object({
    sourceId: z.string().trim().min(1, "Source tag is required.").max(64),
    targetId: z.string().trim().min(1, "Target tag is required.").max(64),
  })
  .refine((data) => data.sourceId !== data.targetId, {
    message: "Source and target tags must be different.",
    path: ["targetId"],
  });

export type BlogTagMergeInput = z.infer<typeof blogTagMergeSchema>;

export function isValidSafeExternalHttpUrl(
  val: string | null | undefined
): boolean {
  if (!val || typeof val !== "string") return true;
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (/[\x00-\x1f\x7f\\]/.test(trimmed) || /\s/.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export const blogAuthorSaveSchema = z.object({
  id: optionalTrimmedString(64).optional(),
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(191, "Display name cannot exceed 191 characters."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Author slug must be at least 2 characters.")
    .max(191, "Author slug cannot exceed 191 characters.")
    .regex(
      BLOG_SLUG_REGEX,
      "Author slug may contain only lowercase letters, numbers, and single hyphens."
    ),
  firstName: optionalTrimmedString(191),
  lastName: optionalTrimmedString(191),
  email: z.preprocess(
    (v) => (typeof v === "string" ? v.trim() || null : v === undefined ? null : v),
    z
      .string()
      .max(255, "Email cannot exceed 255 characters.")
      .email("Please enter a valid email address.")
      .nullable()
  ),
  bio: optionalTrimmedString(4000),
  avatarUrl: optionalSafeUrlString(512, "Avatar image URL"),
  websiteUrl: z.preprocess(
    (v) => (typeof v === "string" ? v.trim() || null : v === undefined ? null : v),
    z
      .string()
      .max(512, "Website URL cannot exceed 512 characters.")
      .refine((s) => isValidSafeExternalHttpUrl(s), {
        message: "Website URL must be a valid http(s) URL.",
      })
      .nullable()
  ),
  adminUserId: optionalTrimmedString(64),
  isLegacyOnly: z.boolean().optional(),
});

export type BlogAuthorSaveInput = z.infer<typeof blogAuthorSaveSchema>;

export const blogMediaMetadataUpdateSchema = z.object({
  id: z.string().trim().min(1, "Media record ID is required.").max(64),
  altText: optionalTrimmedString(500),
  caption: optionalTrimmedString(1000),
  description: optionalTrimmedString(2000),
});

export type BlogMediaMetadataUpdateInput = z.infer<
  typeof blogMediaMetadataUpdateSchema
>;

export const blogSettingsSaveSchema = z.object({
  blogTitle: z
    .string()
    .trim()
    .min(2, "Blog title must be at least 2 characters.")
    .max(255, "Blog title cannot exceed 255 characters."),
  blogDescription: optionalTrimmedString(2000),
  postsPerPage: z.coerce
    .number()
    .int("Posts per page must be a whole number.")
    .min(1, "Posts per page must be at least 1.")
    .max(48, "Posts per page cannot exceed 48."),
  heroMediaId: optionalTrimmedString(64),
  featuredPostId: optionalTrimmedString(64),
  featuredCategoryId: optionalTrimmedString(64),
  seoTitle: optionalTrimmedString(512),
  seoDescription: optionalTrimmedString(1000),
  ogImageUrl: optionalSafeUrlString(512, "Open Graph image URL"),
});

export type BlogSettingsSaveInput = z.infer<typeof blogSettingsSaveSchema>;

export const blogCommentModerationSchema = z.object({
  commentIds: z
    .array(z.string().trim().min(1).max(64))
    .min(1, "Select at least one comment.")
    .max(100, "Cannot moderate more than 100 comments in one batch."),
  targetStatus: z.nativeEnum(BlogCommentStatus),
});

export type BlogCommentModerationInput = z.infer<
  typeof blogCommentModerationSchema
>;

export const blogCommentReplySchema = z.object({
  parentId: z.string().trim().min(1, "Parent comment ID is required.").max(64),
  content: z
    .string()
    .trim()
    .min(1, "Reply content cannot be empty.")
    .max(4000, "Reply cannot exceed 4,000 characters."),
});

export type BlogCommentReplyInput = z.infer<typeof blogCommentReplySchema>;

export const blogCommentDeleteSchema = z.object({
  id: z.string().trim().min(1, "Comment ID is required.").max(64),
});

export type BlogCommentDeleteInput = z.infer<typeof blogCommentDeleteSchema>;

export const BLOG_BULK_ACTION_TYPES = [
  "PUBLISH",
  "MOVE_TO_DRAFT",
  "ARCHIVE",
  "MOVE_TO_TRASH",
  "ASSIGN_CATEGORY",
] as const;

export type BlogBulkActionType = (typeof BLOG_BULK_ACTION_TYPES)[number];

export const BLOG_BULK_MAX_SELECTION = 50;

export const blogBulkOperationSchema = z
  .object({
    action: z.enum(BLOG_BULK_ACTION_TYPES),
    items: z
      .array(
        z.object({
          id: z.string().trim().min(1, "Blog post ID is required.").max(64),
          expectedUpdatedAt: z
            .string()
            .trim()
            .min(1, "Concurrency timestamp is required."),
        })
      )
      .min(1, "Select at least one blog post.")
      .max(
        BLOG_BULK_MAX_SELECTION,
        `Cannot process more than ${BLOG_BULK_MAX_SELECTION} blog posts in one batch.`
      ),
    categoryId: optionalTrimmedString(64).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.action === "ASSIGN_CATEGORY" && !data.categoryId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["categoryId"],
        message: "Select a valid category to assign.",
      });
    }
  });

export type BlogBulkOperationInput = z.infer<typeof blogBulkOperationSchema>;

export const blogDuplicatePostSchema = z.object({
  id: z.string().trim().min(1, "Blog post ID is required.").max(64),
});

export type BlogDuplicatePostInput = z.infer<typeof blogDuplicatePostSchema>;

export const blogPermanentDeleteSchema = z.object({
  id: z.string().trim().min(1, "Blog post ID is required.").max(64),
  expectedUpdatedAt: z
    .string()
    .trim()
    .min(1, "Concurrency timestamp is required for permanent deletion."),
});

export type BlogPermanentDeleteInput = z.infer<typeof blogPermanentDeleteSchema>;

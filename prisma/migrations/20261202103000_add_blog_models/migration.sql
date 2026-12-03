-- =========================================================================
-- MIGRATION: 20261202103000_add_blog_models
-- Target Engine: MySQL 8.0+ / MariaDB 11.x (utf8mb4_unicode_ci)
-- Description: Purely additive migration creating Geeta University Blog
--              and WordPress migration models. Does NOT alter existing tables.
-- Note: Standard CREATE TABLE statements (no IF NOT EXISTS) so conflicts
--       fail visibly during review/deployment.
-- =========================================================================

-- CreateTable
CREATE TABLE `BlogAuthor` (
    `id` VARCHAR(191) NOT NULL,
    `wpUserId` INTEGER NULL,
    `wpUserLogin` VARCHAR(191) NULL,
    `wpUserNicename` VARCHAR(191) NULL,
    `slug` VARCHAR(191) NOT NULL,
    `displayName` VARCHAR(255) NOT NULL,
    `firstName` VARCHAR(191) NULL,
    `lastName` VARCHAR(191) NULL,
    `email` VARCHAR(255) NULL,
    `bio` TEXT NULL,
    `avatarUrl` VARCHAR(512) NULL,
    `websiteUrl` VARCHAR(512) NULL,
    `socialLinks` JSON NULL,
    `wpRoleRaw` VARCHAR(128) NULL,
    `adminUserId` VARCHAR(191) NULL,
    `isLegacyOnly` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `BlogAuthor_wpUserId_key`(`wpUserId`),
    UNIQUE INDEX `BlogAuthor_slug_key`(`slug`),
    INDEX `BlogAuthor_adminUserId_idx`(`adminUserId`),
    INDEX `BlogAuthor_displayName_idx`(`displayName`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlogMedia` (
    `id` VARCHAR(191) NOT NULL,
    `wpAttachmentId` INTEGER NULL,
    `wpParentPostId` INTEGER NULL,
    `wpGuid` VARCHAR(512) NULL,
    `fileName` VARCHAR(255) NOT NULL,
    `originalRelativePath` VARCHAR(512) NULL,
    `originalUrl` VARCHAR(512) NULL,
    `storageKey` VARCHAR(512) NULL,
    `publicPath` VARCHAR(512) NULL,
    `mimeType` VARCHAR(128) NOT NULL,
    `sizeBytes` INTEGER NULL,
    `width` INTEGER NULL,
    `height` INTEGER NULL,
    `sha256` VARCHAR(64) NULL,
    `altText` TEXT NULL,
    `caption` TEXT NULL,
    `description` TEXT NULL,
    `wpAttachmentMetaRaw` LONGTEXT NULL,
    `derivatives` JSON NULL,
    `copyStatus` ENUM('PENDING', 'COPIED', 'VERIFIED', 'MISSING_SOURCE', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `mediaAssetId` VARCHAR(191) NULL,
    `uploadedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `BlogMedia_wpAttachmentId_key`(`wpAttachmentId`),
    UNIQUE INDEX `BlogMedia_storageKey_key`(`storageKey`),
    INDEX `BlogMedia_wpParentPostId_idx`(`wpParentPostId`),
    INDEX `BlogMedia_mimeType_idx`(`mimeType`),
    INDEX `BlogMedia_copyStatus_idx`(`copyStatus`),
    INDEX `BlogMedia_sha256_idx`(`sha256`),
    INDEX `BlogMedia_mediaAssetId_idx`(`mediaAssetId`),
    INDEX `BlogMedia_originalRelativePath_idx`(`originalRelativePath`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlogPost` (
    `id` VARCHAR(191) NOT NULL,
    `wpPostId` INTEGER NULL,
    `wpParentId` INTEGER NULL,
    `wpGuid` VARCHAR(512) NULL,
    `wpOriginalSlug` VARCHAR(255) NULL,
    `slug` VARCHAR(255) NOT NULL,
    `postType` VARCHAR(64) NOT NULL DEFAULT 'post',
    `title` VARCHAR(512) NOT NULL,
    `excerpt` TEXT NULL,
    `contentHtml` LONGTEXT NOT NULL,
    `contentFormat` VARCHAR(32) NOT NULL DEFAULT 'wordpress-html',
    `hasShortcodes` BOOLEAN NOT NULL DEFAULT false,
    `detectedShortcodes` JSON NULL,
    `detectedBlocks` JSON NULL,
    `wpStatusRaw` VARCHAR(64) NULL,
    `status` ENUM('DRAFT', 'PENDING_REVIEW', 'SCHEDULED', 'PUBLISHED', 'PRIVATE', 'ARCHIVED', 'TRASHED') NOT NULL DEFAULT 'DRAFT',
    `authorId` VARCHAR(191) NULL,
    `featuredMediaId` VARCHAR(191) NULL,
    `publishedAt` DATETIME(3) NULL,
    `wpModifiedAt` DATETIME(3) NULL,
    `scheduledFor` DATETIME(3) NULL,
    `commentStatus` VARCHAR(32) NULL,
    `pingStatus` VARCHAR(32) NULL,
    `menuOrder` INTEGER NOT NULL DEFAULT 0,
    `seoTitle` VARCHAR(512) NULL,
    `seoDescription` TEXT NULL,
    `canonicalUrl` VARCHAR(512) NULL,
    `noIndex` BOOLEAN NOT NULL DEFAULT false,
    `noFollow` BOOLEAN NOT NULL DEFAULT false,
    `ogTitle` VARCHAR(512) NULL,
    `ogDescription` TEXT NULL,
    `ogImageUrl` VARCHAR(512) NULL,
    `ogType` VARCHAR(64) NULL,
    `twitterTitle` VARCHAR(512) NULL,
    `twitterDescription` TEXT NULL,
    `twitterImageUrl` VARCHAR(512) NULL,
    `twitterCard` VARCHAR(64) NULL,
    `structuredData` JSON NULL,
    `seoPluginSource` VARCHAR(64) NULL,
    `legacySource` VARCHAR(64) NOT NULL DEFAULT 'wordpress-blog-a',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `BlogPost_wpPostId_key`(`wpPostId`),
    INDEX `BlogPost_slug_idx`(`slug`),
    INDEX `BlogPost_status_publishedAt_idx`(`status`, `publishedAt`),
    INDEX `BlogPost_postType_status_publishedAt_idx`(`postType`, `status`, `publishedAt`),
    INDEX `BlogPost_authorId_idx`(`authorId`),
    INDEX `BlogPost_featuredMediaId_idx`(`featuredMediaId`),
    INDEX `BlogPost_wpParentId_idx`(`wpParentId`),
    UNIQUE INDEX `BlogPost_postType_slug_key`(`postType`, `slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlogTaxonomy` (
    `id` VARCHAR(191) NOT NULL,
    `key` VARCHAR(64) NOT NULL,
    `label` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `hierarchical` BOOLEAN NOT NULL DEFAULT false,
    `isPublic` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `BlogTaxonomy_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlogTerm` (
    `id` VARCHAR(191) NOT NULL,
    `wpTermId` INTEGER NULL,
    `name` VARCHAR(255) NOT NULL,
    `slug` VARCHAR(255) NOT NULL,
    `termGroup` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `BlogTerm_wpTermId_key`(`wpTermId`),
    INDEX `BlogTerm_slug_idx`(`slug`),
    INDEX `BlogTerm_name_idx`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlogTermMeta` (
    `id` VARCHAR(191) NOT NULL,
    `termId` VARCHAR(191) NOT NULL,
    `wpMetaId` INTEGER NULL,
    `metaKey` VARCHAR(255) NOT NULL,
    `metaValue` LONGTEXT NULL,
    `isSerializedPhp` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `BlogTermMeta_wpMetaId_key`(`wpMetaId`),
    INDEX `BlogTermMeta_termId_metaKey_idx`(`termId`, `metaKey`),
    INDEX `BlogTermMeta_metaKey_idx`(`metaKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlogTermTaxonomy` (
    `id` VARCHAR(191) NOT NULL,
    `wpTermTaxonomyId` INTEGER NULL,
    `taxonomyId` VARCHAR(191) NOT NULL,
    `termId` VARCHAR(191) NOT NULL,
    `taxonomyType` VARCHAR(64) NOT NULL,
    `description` TEXT NULL,
    `parentId` VARCHAR(191) NULL,
    `wpParentTermId` INTEGER NULL,
    `count` INTEGER NOT NULL DEFAULT 0,
    `seoTitle` VARCHAR(512) NULL,
    `seoDescription` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `BlogTermTaxonomy_wpTermTaxonomyId_key`(`wpTermTaxonomyId`),
    INDEX `BlogTermTaxonomy_taxonomyId_idx`(`taxonomyId`),
    INDEX `BlogTermTaxonomy_termId_idx`(`termId`),
    INDEX `BlogTermTaxonomy_taxonomyType_idx`(`taxonomyType`),
    INDEX `BlogTermTaxonomy_parentId_idx`(`parentId`),
    UNIQUE INDEX `BlogTermTaxonomy_taxonomyType_termId_key`(`taxonomyType`, `termId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlogPostTaxonomy` (
    `postId` VARCHAR(191) NOT NULL,
    `termTaxonomyId` VARCHAR(191) NOT NULL,
    `termOrder` INTEGER NOT NULL DEFAULT 0,
    `isPrimary` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `BlogPostTaxonomy_termTaxonomyId_idx`(`termTaxonomyId`),
    PRIMARY KEY (`postId`, `termTaxonomyId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlogPostMeta` (
    `id` VARCHAR(191) NOT NULL,
    `postId` VARCHAR(191) NOT NULL,
    `wpMetaId` INTEGER NULL,
    `wpPostId` INTEGER NULL,
    `metaKey` VARCHAR(255) NOT NULL,
    `metaValue` LONGTEXT NULL,
    `isSerializedPhp` BOOLEAN NOT NULL DEFAULT false,
    `isMapped` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `BlogPostMeta_wpMetaId_key`(`wpMetaId`),
    INDEX `BlogPostMeta_postId_metaKey_idx`(`postId`, `metaKey`),
    INDEX `BlogPostMeta_metaKey_idx`(`metaKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlogPostRevision` (
    `id` VARCHAR(191) NOT NULL,
    `postId` VARCHAR(191) NOT NULL,
    `wpRevisionId` INTEGER NULL,
    `wpParentPostId` INTEGER NULL,
    `wpPostType` VARCHAR(64) NULL,
    `wpStatusRaw` VARCHAR(64) NULL,
    `revisionNumber` INTEGER NOT NULL DEFAULT 1,
    `isAutosave` BOOLEAN NOT NULL DEFAULT false,
    `title` VARCHAR(512) NOT NULL,
    `slug` VARCHAR(255) NULL,
    `excerpt` TEXT NULL,
    `contentHtml` LONGTEXT NOT NULL,
    `snapshot` JSON NULL,
    `note` VARCHAR(512) NULL,
    `authorId` VARCHAR(191) NULL,
    `createdByAdminId` VARCHAR(191) NULL,
    `wpCreatedAt` DATETIME(3) NULL,
    `wpModifiedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `BlogPostRevision_wpRevisionId_key`(`wpRevisionId`),
    INDEX `BlogPostRevision_postId_createdAt_idx`(`postId`, `createdAt`),
    INDEX `BlogPostRevision_wpParentPostId_idx`(`wpParentPostId`),
    INDEX `BlogPostRevision_authorId_idx`(`authorId`),
    INDEX `BlogPostRevision_createdByAdminId_idx`(`createdByAdminId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlogComment` (
    `id` VARCHAR(191) NOT NULL,
    `postId` VARCHAR(191) NOT NULL,
    `wpCommentId` INTEGER NULL,
    `wpPostId` INTEGER NULL,
    `parentId` VARCHAR(191) NULL,
    `wpParentId` INTEGER NULL,
    `authorName` VARCHAR(255) NOT NULL,
    `authorEmail` VARCHAR(255) NULL,
    `authorUrl` VARCHAR(512) NULL,
    `authorIp` VARCHAR(64) NULL,
    `userAgent` VARCHAR(512) NULL,
    `wpUserId` INTEGER NULL,
    `content` TEXT NOT NULL,
    `status` ENUM('APPROVED', 'PENDING', 'SPAM', 'TRASHED') NOT NULL DEFAULT 'PENDING',
    `wpApprovedRaw` VARCHAR(32) NULL,
    `commentType` VARCHAR(32) NOT NULL DEFAULT 'comment',
    `commentedAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `BlogComment_wpCommentId_key`(`wpCommentId`),
    INDEX `BlogComment_postId_status_commentedAt_idx`(`postId`, `status`, `commentedAt`),
    INDEX `BlogComment_parentId_idx`(`parentId`),
    INDEX `BlogComment_wpPostId_idx`(`wpPostId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlogCommentMeta` (
    `id` VARCHAR(191) NOT NULL,
    `commentId` VARCHAR(191) NOT NULL,
    `wpMetaId` INTEGER NULL,
    `wpCommentId` INTEGER NULL,
    `metaKey` VARCHAR(255) NOT NULL,
    `metaValue` LONGTEXT NULL,
    `isSerializedPhp` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `BlogCommentMeta_wpMetaId_key`(`wpMetaId`),
    INDEX `BlogCommentMeta_commentId_metaKey_idx`(`commentId`, `metaKey`),
    INDEX `BlogCommentMeta_metaKey_idx`(`metaKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlogSettings` (
    `id` VARCHAR(191) NOT NULL DEFAULT 'default',
    `blogTitle` VARCHAR(255) NOT NULL DEFAULT 'Geeta University Blog',
    `blogDescription` TEXT NULL,
    `heroMediaId` VARCHAR(191) NULL,
    `featuredPostId` VARCHAR(191) NULL,
    `featuredCategoryId` VARCHAR(191) NULL,
    `postsPerPage` INTEGER NOT NULL DEFAULT 12,
    `seoTitle` VARCHAR(512) NULL,
    `seoDescription` TEXT NULL,
    `ogImageUrl` VARCHAR(512) NULL,
    `legacySiteUrl` VARCHAR(512) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `BlogSettings_heroMediaId_idx`(`heroMediaId`),
    INDEX `BlogSettings_featuredPostId_idx`(`featuredPostId`),
    INDEX `BlogSettings_featuredCategoryId_idx`(`featuredCategoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlogMigrationRun` (
    `id` VARCHAR(191) NOT NULL,
    `mode` VARCHAR(32) NOT NULL,
    `status` ENUM('RUNNING', 'DRY_RUN_COMPLETED', 'COMPLETED', 'PARTIAL', 'FAILED') NOT NULL DEFAULT 'RUNNING',
    `sourceIdentifier` VARCHAR(128) NOT NULL,
    `wpTablePrefix` VARCHAR(64) NULL,
    `recordsExamined` INTEGER NOT NULL DEFAULT 0,
    `recordsImported` INTEGER NOT NULL DEFAULT 0,
    `recordsUpdated` INTEGER NOT NULL DEFAULT 0,
    `recordsSkipped` INTEGER NOT NULL DEFAULT 0,
    `recordsFailed` INTEGER NOT NULL DEFAULT 0,
    `summary` JSON NULL,
    `warnings` JSON NULL,
    `errors` JSON NULL,
    `checkpoint` JSON NULL,
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `BlogMigrationRun_mode_status_idx`(`mode`, `status`),
    INDEX `BlogMigrationRun_startedAt_idx`(`startedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `BlogAuthor` ADD CONSTRAINT `BlogAuthor_adminUserId_fkey` FOREIGN KEY (`adminUserId`) REFERENCES `AdminUser`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogMedia` ADD CONSTRAINT `BlogMedia_mediaAssetId_fkey` FOREIGN KEY (`mediaAssetId`) REFERENCES `MediaAsset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogPost` ADD CONSTRAINT `BlogPost_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `BlogAuthor`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogPost` ADD CONSTRAINT `BlogPost_featuredMediaId_fkey` FOREIGN KEY (`featuredMediaId`) REFERENCES `BlogMedia`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogTermMeta` ADD CONSTRAINT `BlogTermMeta_termId_fkey` FOREIGN KEY (`termId`) REFERENCES `BlogTerm`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogTermTaxonomy` ADD CONSTRAINT `BlogTermTaxonomy_taxonomyId_fkey` FOREIGN KEY (`taxonomyId`) REFERENCES `BlogTaxonomy`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogTermTaxonomy` ADD CONSTRAINT `BlogTermTaxonomy_termId_fkey` FOREIGN KEY (`termId`) REFERENCES `BlogTerm`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogTermTaxonomy` ADD CONSTRAINT `BlogTermTaxonomy_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `BlogTermTaxonomy`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogPostTaxonomy` ADD CONSTRAINT `BlogPostTaxonomy_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `BlogPost`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogPostTaxonomy` ADD CONSTRAINT `BlogPostTaxonomy_termTaxonomyId_fkey` FOREIGN KEY (`termTaxonomyId`) REFERENCES `BlogTermTaxonomy`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogPostMeta` ADD CONSTRAINT `BlogPostMeta_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `BlogPost`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogPostRevision` ADD CONSTRAINT `BlogPostRevision_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `BlogPost`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogPostRevision` ADD CONSTRAINT `BlogPostRevision_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `BlogAuthor`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogPostRevision` ADD CONSTRAINT `BlogPostRevision_createdByAdminId_fkey` FOREIGN KEY (`createdByAdminId`) REFERENCES `AdminUser`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogComment` ADD CONSTRAINT `BlogComment_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `BlogPost`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogComment` ADD CONSTRAINT `BlogComment_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `BlogComment`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogCommentMeta` ADD CONSTRAINT `BlogCommentMeta_commentId_fkey` FOREIGN KEY (`commentId`) REFERENCES `BlogComment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogSettings` ADD CONSTRAINT `BlogSettings_heroMediaId_fkey` FOREIGN KEY (`heroMediaId`) REFERENCES `BlogMedia`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogSettings` ADD CONSTRAINT `BlogSettings_featuredPostId_fkey` FOREIGN KEY (`featuredPostId`) REFERENCES `BlogPost`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlogSettings` ADD CONSTRAINT `BlogSettings_featuredCategoryId_fkey` FOREIGN KEY (`featuredCategoryId`) REFERENCES `BlogTermTaxonomy`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


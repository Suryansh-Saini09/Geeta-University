-- Phase 6C.2: Allow multiple BlogMedia rows to share a canonical storageKey
-- Preserves all existing BlogMedia records while replacing BlogMedia_storageKey_key with a non-unique index.

-- DropIndex
DROP INDEX `BlogMedia_storageKey_key` ON `BlogMedia`;

-- CreateIndex
CREATE INDEX `BlogMedia_storageKey_idx` ON `BlogMedia`(`storageKey`);

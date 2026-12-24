-- Run only this file against the database selected by the website's DATABASE_URL.
-- No existing table or account is modified.
CREATE TABLE IF NOT EXISTS `RateLimitBucket` (
    `keyHash` CHAR(64) NOT NULL,
    `attempts` TEXT NOT NULL,
    `expiresAtMs` BIGINT NOT NULL,
    PRIMARY KEY (`keyHash`),
    INDEX `RateLimitBucket_expiresAtMs_idx` (`expiresAtMs`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

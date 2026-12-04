-- Explicit release approval required. Never invoked by Worker startup.
-- Before running: D1 export + PRAGMA table_info(dk_ca/lich).
-- Run only missing statements (see tools/core-branch-migration.mjs).
ALTER TABLE dk_ca ADD COLUMN cn TEXT;
ALTER TABLE lich ADD COLUMN cn TEXT;
-- Nullable metadata only. Rollback code can ignore cn; retain columns/data.

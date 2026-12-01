-- Additive migration from upstream 625ee8c. Manual approval required for Production.
-- Leaves existing rows and attendance/payroll tables unchanged.
ALTER TABLE don ADD COLUMN buoi TEXT;

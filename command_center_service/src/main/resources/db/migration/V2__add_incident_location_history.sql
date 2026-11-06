ALTER TABLE incidents
    ADD COLUMN IF NOT EXISTS location_history JSONB NOT NULL DEFAULT '[]'::jsonb;

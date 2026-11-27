-- GitHub #42 / #46: track when a responder's device was last heard from, and why and until
-- when an on-duty responder is unavailable after asking for a mid-call transfer.
-- All columns are nullable and additive, so earlier releases keep working against this schema.
ALTER TABLE responders ADD COLUMN last_seen_at TIMESTAMPTZ;
ALTER TABLE responders ADD COLUMN unavailable_reason TEXT;
ALTER TABLE responders ADD COLUMN unavailable_until TIMESTAMPTZ;

CREATE TABLE responder_activity_log (
    log_id TEXT PRIMARY KEY,
    responder_id TEXT NOT NULL,
    incident_id TEXT,
    event_type TEXT NOT NULL,
    status TEXT,
    reason TEXT,
    lat DOUBLE PRECISION,
    lng DOUBLE PRECISION,
    occurred_at TIMESTAMPTZ NOT NULL,
    archived BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX idx_responder_activity_log_incident
    ON responder_activity_log (incident_id);
CREATE INDEX idx_responder_activity_log_responder
    ON responder_activity_log (responder_id);
CREATE INDEX idx_responder_activity_log_occurred_at
    ON responder_activity_log (occurred_at DESC);

CREATE TABLE responder_incident_archive (
    incident_id TEXT PRIMARY KEY,
    responder_id TEXT NOT NULL,
    order_id TEXT,
    priority_level TEXT,
    incident_category TEXT,
    suspect_status TEXT,
    subject JSONB,
    dispatched_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ NOT NULL,
    archived_at TIMESTAMPTZ NOT NULL,
    log_entry_count INTEGER NOT NULL
);
CREATE INDEX idx_responder_incident_archive_archived_at
    ON responder_incident_archive (archived_at DESC);

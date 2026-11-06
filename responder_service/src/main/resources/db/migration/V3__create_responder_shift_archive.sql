CREATE TABLE responder_shift_archive (
    shift_id TEXT PRIMARY KEY,
    responder_id TEXT NOT NULL,
    responder_name TEXT,
    responder_callsign TEXT,
    login_at TIMESTAMPTZ NOT NULL,
    logout_at TIMESTAMPTZ NOT NULL,
    archived_at TIMESTAMPTZ NOT NULL,
    log_entry_count INTEGER NOT NULL
);
CREATE INDEX idx_responder_shift_archive_archived_at
    ON responder_shift_archive (archived_at DESC);
CREATE INDEX idx_responder_shift_archive_responder
    ON responder_shift_archive (responder_id);

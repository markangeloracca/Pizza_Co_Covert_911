CREATE TABLE responder_dispatches (
    responder_id TEXT NOT NULL,
    incident_id TEXT NOT NULL,
    event_id TEXT,
    event_type TEXT,
    occurred_at TIMESTAMPTZ,
    order_id TEXT,
    priority_level TEXT,
    incident_category TEXT,
    suspect_status TEXT,
    tactical_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
    location JSONB,
    subject JSONB,
    status TEXT NOT NULL,
    received_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (responder_id, incident_id)
);
CREATE TABLE dispatch_status_history (
    responder_id TEXT NOT NULL,
    incident_id TEXT NOT NULL,
    sequence_number INTEGER NOT NULL,
    status TEXT NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (
        responder_id,
        incident_id,
        sequence_number
    ),
    CONSTRAINT fk_dispatch_status_history
        FOREIGN KEY (responder_id, incident_id)
        REFERENCES responder_dispatches (
            responder_id,
            incident_id
        )
        ON DELETE CASCADE
);
CREATE INDEX idx_responder_dispatches_status
    ON responder_dispatches (status);
CREATE INDEX idx_responder_dispatches_updated_at
    ON responder_dispatches (updated_at DESC);
CREATE INDEX idx_responder_dispatches_incident
    ON responder_dispatches (incident_id);
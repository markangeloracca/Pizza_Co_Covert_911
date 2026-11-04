CREATE TABLE incidents (
    incident_id TEXT PRIMARY KEY,
    source_order_id TEXT,
    victim_id TEXT,
    victim_name TEXT,
    victim_phone TEXT,
    home_address TEXT,
    emergency_contact JSONB,
    incident_category TEXT NOT NULL,
    priority_level TEXT NOT NULL,
    suspect_status TEXT NOT NULL,
    tactical_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
    unrecognized JSONB NOT NULL DEFAULT '[]'::jsonb,
    coordinates JSONB,
    full_address TEXT,
    covert_notes_history JSONB NOT NULL DEFAULT '[]'::jsonb,
    latest_report_status TEXT NOT NULL,
    state TEXT NOT NULL,
    needs_operator_review BOOLEAN NOT NULL DEFAULT FALSE,
    assigned_responder_id TEXT,
    declined_responder_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    dispatched_at TIMESTAMPTZ,
    accepted_at TIMESTAMPTZ,
    en_route_at TIMESTAMPTZ,
    on_scene_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ
);
CREATE TABLE responders (
    responder_id TEXT PRIMARY KEY,
    callsign TEXT,
    state TEXT NOT NULL,
    lat DOUBLE PRECISION,
    lng DOUBLE PRECISION,
    assigned_incident_id TEXT,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE dispatch_assignments (
    assignment_id TEXT PRIMARY KEY,
    incident_id TEXT NOT NULL,
    order_id TEXT,
    responder_id TEXT,
    priority_level TEXT NOT NULL,
    incident_category TEXT NOT NULL,
    status TEXT NOT NULL,
    reason TEXT,
    distance_km DOUBLE PRECISION,
    assigned_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX idx_incidents_victim_state
    ON incidents (victim_id, state);
CREATE INDEX idx_incidents_state_priority
    ON incidents (state, priority_level);
CREATE INDEX idx_incidents_assigned_responder
    ON incidents (assigned_responder_id);
CREATE INDEX idx_responders_state
    ON responders (state);
CREATE INDEX idx_dispatch_assignments_incident
    ON dispatch_assignments (incident_id);
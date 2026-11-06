CREATE TABLE caller_latest_locations (
    user_id               TEXT PRIMARY KEY,
    order_id              TEXT,
    lat                   DOUBLE PRECISION NOT NULL,
    lng                   DOUBLE PRECISION NOT NULL,
    accuracy_meters       DOUBLE PRECISION,
    heading_degrees       DOUBLE PRECISION,
    speed_mps             DOUBLE PRECISION,
    captured_at           TIMESTAMPTZ NOT NULL,
    updated_at            TIMESTAMPTZ NOT NULL
);

CREATE TABLE caller_location_history (
    id                    BIGSERIAL PRIMARY KEY,
    event_id              TEXT NOT NULL UNIQUE,
    user_id               TEXT NOT NULL,
    order_id              TEXT,
    lat                   DOUBLE PRECISION NOT NULL,
    lng                   DOUBLE PRECISION NOT NULL,
    accuracy_meters       DOUBLE PRECISION,
    heading_degrees       DOUBLE PRECISION,
    speed_mps             DOUBLE PRECISION,
    captured_at           TIMESTAMPTZ NOT NULL,
    recorded_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_caller_location_history_user_time
    ON caller_location_history (user_id, captured_at DESC);
CREATE INDEX idx_caller_location_history_order_time
    ON caller_location_history (order_id, captured_at DESC);

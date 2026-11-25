CREATE TABLE identity_verifications (
    customer_id TEXT PRIMARY KEY,
    session_lookup TEXT NOT NULL,
    session_id_ciphertext BYTEA NOT NULL,
    status TEXT NOT NULL,
    last_error_code TEXT,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX idx_identity_verifications_session_lookup
    ON identity_verifications (session_lookup);
CREATE INDEX idx_identity_verifications_status
    ON identity_verifications (status);
CREATE INDEX idx_identity_verifications_updated_at
    ON identity_verifications (updated_at DESC);

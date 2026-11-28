CREATE TABLE leetkob.auth_sessions (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  user_id uuid NOT NULL REFERENCES leetkob.users(user_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  CHECK (isfinite(created_at) AND isfinite(expires_at) AND expires_at > created_at)
);
CREATE INDEX auth_sessions_user_id_idx ON leetkob.auth_sessions (user_id);
CREATE INDEX auth_sessions_expires_at_idx ON leetkob.auth_sessions (expires_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON leetkob.auth_sessions TO leetkob_app;

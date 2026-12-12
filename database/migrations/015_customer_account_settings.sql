ALTER TABLE users
  ADD COLUMN avatar_key TEXT UNIQUE,
  ADD COLUMN deleted_at TIMESTAMPTZ,
  ADD CONSTRAINT users_avatar_key_format CHECK (avatar_key IS NULL OR avatar_key ~ '^[a-f0-9]{32}\.webp$'),
  ADD CONSTRAINT users_deleted_account_check CHECK (
    deleted_at IS NULL OR (
      role = 'user' AND NOT is_active AND avatar_key IS NULL AND preferred_cinema_id IS NULL
      AND password_hash = '' AND full_name = 'Deleted Customer'
      AND email ~ '^deleted-[a-f0-9]{32}@accounts\.invalid$'
    )
  );

CREATE TABLE auth_sessions (
  id UUID PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX idx_auth_sessions_user ON auth_sessions(user_id);
CREATE INDEX idx_auth_sessions_expiry ON auth_sessions(expires_at);

CREATE TABLE account_email_changes (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES auth_sessions(id) ON DELETE CASCADE,
  request_id UUID NOT NULL,
  destination VARCHAR(255) NOT NULL,
  code_digest BYTEA NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  resend_after TIMESTAMPTZ NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5)
);

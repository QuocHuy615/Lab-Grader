ALTER TABLE leetkob.users
  ADD COLUMN locked_at timestamptz CHECK (locked_at IS NULL OR isfinite(locked_at));

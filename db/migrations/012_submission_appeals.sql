CREATE TABLE leetkob.submission_appeals (
  appeal_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id text NOT NULL REFERENCES leetkob.submissions(submission_id),
  constraint_id text NOT NULL CHECK (constraint_id ~ '^C[1-9][0-9]*$'),
  explanation text NOT NULL CHECK (char_length(btrim(explanation)) BETWEEN 1 AND 1000),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (submission_id, constraint_id)
);

GRANT SELECT, INSERT ON leetkob.submission_appeals TO leetkob_app;

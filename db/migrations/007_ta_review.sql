ALTER TABLE leetkob.judge_results
  ADD COLUMN review_random uuid NOT NULL DEFAULT gen_random_uuid();

CREATE TABLE leetkob.review_decisions (
  review_id text PRIMARY KEY CHECK (review_id ~ '^review-[a-f0-9]{32}$'),
  submission_id text NOT NULL REFERENCES leetkob.submissions(submission_id),
  constraint_id text NOT NULL CHECK (constraint_id ~ '^C[1-9][0-9]*$'),
  revision text NOT NULL CHECK (revision ~ '^[a-f0-9]{32}$'),
  version integer NOT NULL CHECK (version >= 2),
  verdict text NOT NULL CHECK (verdict IN ('pass','violation')),
  evidence jsonb NOT NULL CHECK (jsonb_typeof(evidence) = 'array'),
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 1000),
  actor_id uuid NOT NULL REFERENCES leetkob.users(user_id),
  decided_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (submission_id, constraint_id)
);
CREATE TABLE leetkob.review_events (
  review_id text NOT NULL REFERENCES leetkob.review_decisions(review_id),
  version integer NOT NULL CHECK (version >= 2),
  revision text NOT NULL,
  previous_verdict text NOT NULL CHECK (previous_verdict IN ('pass','violation','unsure')),
  verdict text NOT NULL CHECK (verdict IN ('pass','violation')),
  evidence jsonb NOT NULL CHECK (jsonb_typeof(evidence) = 'array'),
  reason text NOT NULL,
  actor_id uuid NOT NULL REFERENCES leetkob.users(user_id),
  decided_at timestamptz NOT NULL,
  PRIMARY KEY (review_id, version)
);
GRANT SELECT, INSERT, UPDATE ON leetkob.review_decisions TO leetkob_app;
GRANT SELECT, INSERT ON leetkob.review_events TO leetkob_app;

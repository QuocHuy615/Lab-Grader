CREATE TABLE leetkob.submissions (
  submission_id text PRIMARY KEY DEFAULT ('sub-' || replace(gen_random_uuid()::text, '-', ''))
    CHECK (submission_id ~ '^sub-[a-f0-9]{32}$'),
  submission_no bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  lab_id text NOT NULL REFERENCES leetkob.labs(lab_id),
  student_id uuid NOT NULL REFERENCES leetkob.users(user_id),
  language text NOT NULL CHECK (language = 'cpp17'),
  source text NOT NULL CHECK (octet_length(source) BETWEEN 1 AND 65536 AND source ~ '[^[:space:]]'),
  submitted_at timestamptz NOT NULL CHECK (isfinite(submitted_at))
);
CREATE INDEX submissions_counted_idx ON leetkob.submissions
  (lab_id, student_id, submitted_at DESC, submission_no DESC);
CREATE INDEX submissions_student_idx ON leetkob.submissions (student_id);

CREATE TABLE leetkob.judge_jobs (
  job_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id text NOT NULL UNIQUE REFERENCES leetkob.submissions(submission_id),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX judge_jobs_pending_idx ON leetkob.judge_jobs (created_at, job_id)
  WHERE status = 'queued';

GRANT SELECT, INSERT ON leetkob.submissions TO leetkob_app;
GRANT USAGE, SELECT ON SEQUENCE leetkob.submissions_submission_no_seq TO leetkob_app;
GRANT SELECT, INSERT, UPDATE ON leetkob.judge_jobs TO leetkob_app;

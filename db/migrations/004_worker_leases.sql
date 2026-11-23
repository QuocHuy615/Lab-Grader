ALTER TABLE leetkob.judge_jobs
  ADD COLUMN claim_token uuid,
  ADD COLUMN lease_until timestamptz,
  ADD COLUMN available_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN last_error text CHECK (last_error IN ('judge-error', 'invalid-result', 'job-timeout', 'lease-expired')),
  ADD CONSTRAINT judge_jobs_attempt_limit CHECK (attempts <= 3),
  ADD CONSTRAINT judge_jobs_lease_state CHECK (
    (status = 'running' AND claim_token IS NOT NULL AND lease_until IS NOT NULL AND isfinite(lease_until))
    OR (status <> 'running' AND claim_token IS NULL AND lease_until IS NULL)
  ),
  ADD CONSTRAINT judge_jobs_job_submission_unique UNIQUE (job_id, submission_id);

CREATE INDEX judge_jobs_expired_idx ON leetkob.judge_jobs (lease_until, job_id)
  WHERE status = 'running';

CREATE TABLE leetkob.judge_results (
  job_id uuid PRIMARY KEY,
  submission_id text NOT NULL UNIQUE,
  verdict text NOT NULL CHECK (verdict IN ('AC', 'WA', 'TLE', 'MLE', 'RE', 'CE')),
  tests jsonb NOT NULL CHECK (jsonb_typeof(tests) = 'array'),
  completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (job_id, submission_id) REFERENCES leetkob.judge_jobs(job_id, submission_id)
);
GRANT SELECT, INSERT ON leetkob.judge_results TO leetkob_app;

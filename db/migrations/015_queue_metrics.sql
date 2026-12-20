CREATE INDEX submissions_submitted_at_idx
  ON leetkob.submissions (submitted_at);

CREATE INDEX judge_results_completed_at_idx
  ON leetkob.judge_results (completed_at);

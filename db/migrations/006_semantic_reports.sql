ALTER TABLE leetkob.judge_results
  ADD COLUMN semantic_review jsonb,
  ADD CONSTRAINT judge_results_semantic_shape CHECK (
    semantic_review IS NULL OR (verdict = 'AC' AND hard_rules IS NOT NULL
      AND jsonb_typeof(semantic_review) = 'object')
  );

CREATE TABLE leetkob.model_lab_usage (
  lab_id text PRIMARY KEY REFERENCES leetkob.labs(lab_id),
  calls integer NOT NULL CHECK (calls BETWEEN 1 AND 10000)
);
GRANT SELECT, INSERT, UPDATE ON leetkob.model_lab_usage TO leetkob_app;

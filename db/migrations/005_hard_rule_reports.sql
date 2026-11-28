ALTER TABLE leetkob.judge_results
  ADD COLUMN hard_rules jsonb,
  ADD CONSTRAINT judge_results_hard_rules_shape CHECK (
    hard_rules IS NULL OR
    (verdict = 'AC' AND jsonb_typeof(hard_rules) = 'object')
  );

ALTER TABLE leetkob.labs
  ADD COLUMN max_score_units smallint NOT NULL DEFAULT 1000
  CHECK (max_score_units BETWEEN 100 AND 10000);

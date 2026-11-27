ALTER TABLE leetkob.labs
  ADD COLUMN published_at timestamptz CHECK (published_at IS NULL OR isfinite(published_at)),
  ADD COLUMN published_by uuid REFERENCES leetkob.users(user_id);

CREATE TABLE leetkob.published_grades (
  lab_id text NOT NULL REFERENCES leetkob.labs(lab_id),
  user_id uuid NOT NULL REFERENCES leetkob.users(user_id),
  submission_id text NOT NULL REFERENCES leetkob.submissions(submission_id),
  max_score_units smallint NOT NULL CHECK (max_score_units BETWEEN 100 AND 10000),
  base_score_units integer NOT NULL CHECK (base_score_units >= 0),
  deduction_units integer NOT NULL CHECK (deduction_units >= 0),
  final_score_units integer NOT NULL CHECK (final_score_units >= 0),
  verdict text NOT NULL CHECK (verdict IN ('AC', 'WA', 'TLE', 'MLE', 'RE', 'CE')),
  violations jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(violations) = 'array'),
  published_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (lab_id, user_id)
);

GRANT SELECT, INSERT, UPDATE ON leetkob.published_grades TO leetkob_app;

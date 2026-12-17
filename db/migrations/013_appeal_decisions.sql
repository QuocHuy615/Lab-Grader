CREATE TABLE leetkob.submission_appeal_decisions (
  appeal_id uuid PRIMARY KEY REFERENCES leetkob.submission_appeals(appeal_id),
  decided_by uuid NOT NULL REFERENCES leetkob.users(user_id),
  decided_at timestamptz NOT NULL CHECK (isfinite(decided_at)),
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 1000),
  previous_score_units integer NOT NULL CHECK (previous_score_units >= 0),
  final_score_units integer NOT NULL CHECK (final_score_units >= 0)
);

GRANT SELECT, INSERT ON leetkob.submission_appeal_decisions TO leetkob_app;
GRANT UPDATE (status) ON leetkob.submission_appeals TO leetkob_app;

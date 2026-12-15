// $1 is always a lab ID. Select counted attempts before looking at judge results.
export const countedSubmissions = `
  SELECT DISTINCT ON (s.student_id)
    s.student_id,
    s.submission_id
  FROM leetkob.submissions s
  JOIN leetkob.labs l USING (lab_id)
  WHERE s.lab_id = $1
    AND s.submitted_at >= l.opens_at
    AND s.submitted_at < l.deadline
  ORDER BY s.student_id, s.submitted_at DESC, s.submission_no DESC
`;

// Rank pass pairs within the lab, without test I/O, identities or provider logs.
export const reviewCandidates = `WITH latest AS (${countedSubmissions}),
raw AS (
  SELECT
    s.submission_id,
    s.submitted_at,
    s.source,
    c.constraint_id,
    c.text AS constraint_text,
    c.deduction_units,
    l.statement,
    'review-' || md5(jsonb_build_array(s.submission_id, c.constraint_id)::text) AS review_id,
    md5(r.review_random::text || ':' || c.constraint_id) AS sample_key,
    CASE
      WHEN h.entry IS NOT NULL THEN 'hard'
      WHEN m.entry IS NOT NULL THEN 'model'
      ELSE 'system'
    END AS origin,
    COALESCE(
      h.entry,
      m.entry,
      '{"verdict":"unsure","reason":"report-unavailable","evidence":[]}'::jsonb
    ) AS proposal
  FROM latest x
  JOIN leetkob.submissions s USING (submission_id)
  JOIN leetkob.judge_results r USING (submission_id)
  JOIN leetkob.labs l USING (lab_id)
  JOIN leetkob.constraints c USING (lab_id)
  LEFT JOIN LATERAL (
    SELECT e AS entry
    FROM jsonb_array_elements(
      COALESCE(r.hard_rules->'report'->'decisions', '[]'::jsonb)
    ) e
    WHERE e->>'constraintId' = c.constraint_id
      AND EXISTS (
        SELECT 1
        FROM jsonb_array_elements(
          COALESCE(r.hard_rules->'constraints', '[]'::jsonb)
        ) snapshot
        WHERE snapshot->>'constraintId' = c.constraint_id
          AND snapshot->>'text' = c.text
      )
    LIMIT 1
  ) h ON true
  LEFT JOIN LATERAL (
    SELECT e AS entry
    FROM jsonb_array_elements(
      COALESCE(r.semantic_review->'report'->'decisions', '[]'::jsonb)
    ) e
    WHERE e->>'constraintId' = c.constraint_id
      AND r.semantic_review->>'statement' = l.statement
      AND EXISTS (
        SELECT 1
        FROM jsonb_array_elements(
          COALESCE(r.hard_rules->'constraints', '[]'::jsonb)
        ) snapshot
        WHERE snapshot->>'constraintId' = c.constraint_id
          AND snapshot->>'text' = c.text
      )
    LIMIT 1
  ) m ON true
  WHERE r.verdict = 'AC'
),
proposed AS (
  SELECT
    *,
    COALESCE(proposal->>'verdict', 'unsure') AS verdict,
    md5(jsonb_build_array(constraint_text, deduction_units, statement, proposal)::text) AS revision
  FROM raw
),
ranked AS (
  SELECT
    *,
    row_number() OVER (
      PARTITION BY verdict
      ORDER BY sample_key, review_id
    ) AS pass_rank,
    count(*) FILTER (WHERE verdict = 'pass') OVER () AS pass_count
  FROM proposed
),
active AS (
  SELECT
    p.*,
    (p.verdict <> 'pass' OR p.pass_rank <= (p.pass_count + 9) / 10) AS selected,
    COALESCE(d.version, 1) AS version,
    (d.revision = p.revision) AS decided,
    d.verdict AS decision_verdict,
    d.evidence AS decision_evidence,
    d.reason AS decision_reason,
    d.actor_id,
    d.decided_at
  FROM ranked p
  LEFT JOIN leetkob.review_decisions d USING (review_id)
)
`;

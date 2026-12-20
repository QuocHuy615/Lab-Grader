ALTER TABLE leetkob.judge_jobs
  ADD COLUMN traceparent text CHECK (
    traceparent ~ '^00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2}$'
  );

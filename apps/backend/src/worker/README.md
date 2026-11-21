# Worker boundary

Reserved for the separately started worker process that consumes persistent jobs
and stores one effective set of verdicts. It may call judge/checker modules but
must not start the HTTP listener. No worker entry point or queue exists yet.

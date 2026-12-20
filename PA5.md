# PA5 deployment

## Public site and version

- Public site https://labgrader.pro.vn/
- Release check https://labgrader.pro.vn/api/version

The production proxy strips `/api` before forwarding requests to the backend.
The backend records the full Git commit at build time. The version response
identifies the running release and has `Cache-Control: no-store`.
The first PA5 candidate at `0eeb165` was verified over HTTPS in
[CI run #59](https://github.com/QuocHuy615/Lab-Grader/actions/runs/50625080360).
Check the public SHA again against the final tag when submitting.

## Deploy

1. Bring the reviewed release into `main`. Open the repository's **Actions → CI**
   workflow and choose **Run workflow → main**.
2. The workflow runs the checks, then invokes the existing VPS deploy script with
   the tested SHA. Its final step checks the HTTPS version response against that
   same SHA.
3. Open the public site, verify a marking account can sign in, and confirm the
   submission worker handles a synthetic test submission. At submission time,
   compare the public commit with `git rev-parse 'pa5^{commit}'`.

Production uses the existing GitHub Actions `production` environment and its
VPS SSH secrets. Backend and worker settings belong in the deployment's ignored
`.env` and `.env.database`, and PostgreSQL passwords in its ignored
`.secrets/`. The frontend uses the same-origin `/api` proxy. The local
configuration is documented in the [README](README.md#prerequisites--setup).

## Roll back

Record the last confirmed working SHA before deploying. If the release fails,
revert the application changes in a PR to `main`, retaining migration files
already applied to the database. After merging the revert, run the same CI
workflow on `main`. Check HTTPS, the commit of the rollback build and a
synthetic submission before calling the rollback complete. Restoring a database
backup is a separate recovery operation.

## Submission logs and traces

See [submission observability](docs/observability.md) for the log fields,
queue trace context and OTLP export setup.

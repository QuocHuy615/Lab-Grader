# Deployment version endpoint

`GET /version` returns HTTP 200 with `{ "commit": "<full Git commit SHA>" }`.
The commit is recorded when the backend is built and loaded once on startup.
This route requires no login and uses `Cache-Control: no-store`.

`HEAD /version` returns the same status and headers without a body.
Other methods return 405 with `Allow: GET, HEAD`. Query strings return 400.
An unknown build revision returns 503, including when running a source-only
development server. On the production host the existing Nginx API mapping
exposes this endpoint at `/api/version`.

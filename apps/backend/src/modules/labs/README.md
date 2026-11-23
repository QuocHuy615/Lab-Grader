# Labs module

- `lab.routes.ts`: method/auth matching, class preflight, then bounded JSON parsing.
- `lab.validation.ts`: strict body/path validation, date/Unicode/byte limits.
- `lab.controller.ts`: public HTTP results and safe Problem Details mapping.
- `lab.service.ts`: trusted actor identity and persistence orchestration.
- `lab.repository.ts`: PostgreSQL preflight and atomic `createLab`, rechecking
  database role/membership under row locks.
- `lab.types.ts`: public/input types and the injectable LabStore boundary.

Endpoint: `POST /classes/:classId/labs`. Authentication must supply a server-side
database userId; real login/session management is a separate pending feature.
Do not expose the repository directly to browser code or trust actor IDs in a
request body. Contract tests use a synthetic store; database integration tests
exercise the actual HTTP-to-PostgreSQL path.

# Labs module

`lab.repository.ts` contains the existing transactional `createLab` operation;
`lab.types.ts` contains its input/output types and the PA2 lab reference type.
The repository rechecks database role/membership and owns the atomic SQL writes.
The create-lab route, HTTP validation/controller and service are still pending.
Add those files when implementing their behavior; do not expose the repository
directly to browser code or trust actor IDs supplied in a request body.

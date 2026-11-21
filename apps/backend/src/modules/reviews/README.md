# Reviews module

- `review.routes.ts`: endpoint registration, exact path/method matching and auth.
- `review.controller.ts`: HTTP validation/errors/response mapping.
- `review.validation.ts`: lab ID and pagination validation.
- `review.service.ts`: class ownership and review queue pagination behavior.
- `review.repository.ts`: the PA2 injected in-memory data adapter and ordering.
- `review.types.ts`: module data types.

The public `/labs/{labId}/review-queue` contract is unchanged. This is still not a
database-backed review queue or a worker job queue.

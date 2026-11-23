import type { Principal } from "./modules/auth/auth.types.js";
import type { Lab, LabStore } from "./modules/labs/lab.types.js";
import type { Review } from "./modules/reviews/review.types.js";

export interface AppDependencies {
  labs: readonly Lab[];
  reviews: readonly Review[];
  // Resolve opaque credentials server-side; never trust roles supplied by callers.
  authenticate: (token: string) => Principal | undefined;
  labStore?: LabStore;
  now?: () => Date;
}

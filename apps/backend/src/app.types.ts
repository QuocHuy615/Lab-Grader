import type { AppealStore } from "./modules/appeals/appeal.types.js";
import type { Principal } from "./modules/auth/auth.types.js";
import type { Lab, LabStore } from "./modules/labs/lab.types.js";
import type { Review } from "./modules/reviews/review.types.js";
import type { AuthService } from "./modules/auth/auth.service.js";
import type { SubmissionStore } from "./modules/submissions/submission.types.js";
import type { TaReviewStore } from "./modules/reviews/ta-review.types.js";
import type { CatalogStore } from "./modules/catalog/catalog.types.js";
import type { ClassStudentStore } from "./modules/classes/class-student.types.js";
import type { AdminClassStore } from "./modules/classes/admin-class.types.js";
import type { AdminUserStore } from "./modules/users/admin-user.types.js";
import type { SubmissionTelemetry } from "./observability/submission-telemetry.js";
import type { RequestHandler } from "express";

export interface AppDependencies {
  labs: readonly Lab[];
  reviews: readonly Review[];
  buildCommit?: string;
  frontendUrl?: string;
  observeHttp?: RequestHandler;
  // Resolve opaque credentials server-side; never trust roles supplied by callers.
  authenticate: (
    token: string,
  ) => Principal | undefined | Promise<Principal | undefined>;
  auth?: AuthService;
  labStore?: LabStore;
  submissionStore?: SubmissionStore;
  submissionTelemetry?: SubmissionTelemetry;
  appealStore?: AppealStore;
  reviewStore?: TaReviewStore;
  catalogStore?: CatalogStore;
  classStudentStore?: ClassStudentStore;
  adminClassStore?: AdminClassStore;
  adminUserStore?: AdminUserStore;
  now?: () => Date;
}

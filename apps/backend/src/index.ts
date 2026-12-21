import { loadJwtConfigFromEnv, loadRootEnv } from "./config/env.js";
import { readBuildCommit } from "./config/build.js";
import { createApp } from "./app.js";
import { createDemoDependencies } from "./fixtures/demo.js";
import { createDatabasePool } from "./db/pool.js";
import { createPostgresLabStore } from "./modules/labs/lab.repository.js";
import { createPostgresAuthStore } from "./modules/auth/auth.repository.js";
import { createAuthService } from "./modules/auth/auth.service.js";
import { createPostgresSubmissionStore } from "./modules/submissions/submission.repository.js";
import { createPostgresReviewStore } from "./modules/reviews/ta-review.repository.js";
import { createPostgresCatalogStore } from "./modules/catalog/catalog.repository.js";
import { createPostgresClassStudentStore } from "./modules/classes/class-student.repository.js";
import { createPostgresAdminClassStore } from "./modules/classes/admin-class.repository.js";
import { createPostgresAdminUserStore } from "./modules/users/admin-user.repository.js";
import { createPostgresAppealStore } from "./modules/appeals/appeal.repository.js";
import { createSubmissionTelemetry } from "./observability/submission-telemetry.js";
import {
  createHttpMetrics,
  renderModelActivity,
} from "./observability/activity-metrics.js";
import { readQueueMetrics } from "./observability/queue-metrics.repository.js";
import {
  readQueueMetricsPort,
  startQueueMetricsServer,
} from "./observability/queue-metrics.server.js";

loadRootEnv(true);

const portText = process.env.PORT ?? "3000";
if (!/^[0-9]+$/.test(portText) || Number(portText) > 65535) {
  throw new Error("PORT must be an integer between 0 and 65535.");
}

const metricsPort = readQueueMetricsPort(process.env.METRICS_PORT);
if (metricsPort !== undefined && !process.env.DATABASE_URL) {
  throw new Error("METRICS_PORT requires a database connection.");
}

const demo = process.env.LAB_GRADER_DEMO === "1";
const pool = process.env.DATABASE_URL
  ? createDatabasePool(process.env.DATABASE_URL)
  : undefined;
pool?.on("error", () => console.error("Database connection error."));
const jwtConfig = loadJwtConfigFromEnv();
const auth = pool
  ? createAuthService(createPostgresAuthStore(pool), undefined, jwtConfig)
  : undefined;
const demoDependencies = demo ? createDemoDependencies() : undefined;
const submissionTelemetry = createSubmissionTelemetry("api");
const httpMetrics = metricsPort === undefined ? undefined : createHttpMetrics();
const app = createApp({
  labs: demoDependencies?.labs ?? [],
  reviews: demoDependencies?.reviews ?? [],
  buildCommit: readBuildCommit(),
  frontendUrl: process.env.FRONTEND_URL,
  observeHttp: httpMetrics?.observe,
  authenticate: (token) =>
    demoDependencies?.authenticate(token) ?? auth?.authenticate(token),
  auth,
  labStore: pool ? createPostgresLabStore(pool) : undefined,
  submissionStore: pool ? createPostgresSubmissionStore(pool) : undefined,
  submissionTelemetry,
  appealStore: pool ? createPostgresAppealStore(pool) : undefined,
  reviewStore: pool ? createPostgresReviewStore(pool) : undefined,
  catalogStore: pool ? createPostgresCatalogStore(pool) : undefined,
  classStudentStore: pool ? createPostgresClassStudentStore(pool) : undefined,
  adminClassStore: pool ? createPostgresAdminClassStore(pool) : undefined,
  adminUserStore: pool ? createPostgresAdminUserStore(pool) : undefined,
});
const server = app.listen(Number(portText), "127.0.0.1", (error) => {
  if (error) throw error;
  const address = server.address();
  if (address && typeof address !== "string") {
    console.log(
      `LeeTKOB backend listening on http://127.0.0.1:${address.port}`,
    );
    if (demo) console.log("Demo mode: synthetic data only.");
  }
});

const metricsServer =
  pool && httpMetrics && metricsPort !== undefined
    ? startQueueMetricsServer(
        () => readQueueMetrics(pool),
        metricsPort,
        async () => [
          ...httpMetrics.render(),
          ...(await renderModelActivity(
            pool,
            Number(process.env.MODEL_LAB_CALL_LIMIT ?? 200),
          )),
        ],
      )
    : undefined;
metricsServer?.on("error", () => {
  console.error("Queue metrics listener could not start.");
});

function closeHttpServers() {
  const closures = [
    new Promise<void>((resolve) => {
      server.close(() => resolve());
    }),
  ];
  if (metricsServer) {
    closures.push(
      new Promise<void>((resolve) => {
        metricsServer.close(() => resolve());
      }),
    );
  }
  return Promise.all(closures);
}

async function shutdown() {
  await closeHttpServers();
  await Promise.all([pool?.end(), submissionTelemetry.shutdown()]);
}

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    void shutdown().catch(() =>
      console.error("API shutdown did not complete."),
    );
  });
}

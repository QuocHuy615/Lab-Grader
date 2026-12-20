import { readFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

const total = 80;
const burstLimitMs = 10_000;
const runLimitMs = 15 * 60_000;
const pollingMs = 6_000;
const verdicts = new Set(["AC", "WA", "CE", "RE", "TLE", "MLE"]);
const source = '#include <iostream>\nint main() { std::cout << "42\\n"; }\n';
const accounts = [];
const requestStatuses = {};
let cutoff;
let login429 = 0;

function emit(event, fields) {
  console.log(
    JSON.stringify({ event, utc: new Date().toISOString(), ...fields }),
  );
}

function percentile(values, quantile) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * quantile;
  const lower = Math.floor(index);
  return Math.round(
    sorted[lower] +
      (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower),
  );
}

function tally(values) {
  const counts = {};
  for (const value of values) counts[value] = (counts[value] ?? 0) + 1;
  return counts;
}

async function readConfig() {
  const base = new URL(process.env.BASE_URL);
  const labFixture = process.env.LOAD_ACCOUNTS_FILE
    ? JSON.parse(await readFile(process.env.LOAD_ACCOUNTS_FILE, "utf8"))
    : {
        labId: process.env.LOAD_LAB_ID,
        accounts: JSON.parse(process.env.LOAD_ACCOUNTS_JSON),
      };
  if (
    !(
      base.protocol === "https:" ||
      (base.protocol === "http:" &&
        ["127.0.0.1", "localhost"].includes(base.hostname))
    ) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    !/^lab-[a-z0-9][a-z0-9-]{0,59}$/.test(labFixture.labId) ||
    !Array.isArray(labFixture.accounts) ||
    labFixture.accounts.length !== total ||
    !labFixture.accounts.every(
      (account) =>
        typeof account?.email === "string" &&
        account.email.includes("@") &&
        typeof account.password === "string" &&
        account.password.length > 0,
    ) ||
    new Set(labFixture.accounts.map(({ email }) => email.trim().toLowerCase()))
      .size !== total
  )
    throw new Error(
      "Supply the API base URL, lab ID and exactly 80 distinct student credentials.",
    );
  if (!base.pathname.endsWith("/")) base.pathname += "/";
  return { base, ...labFixture };
}

async function request(base, path, { token, body, method = "GET" } = {}) {
  const response = await fetch(new URL(path, base), {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(
      Math.max(1, Math.min(10_000, cutoff - performance.now())),
    ),
  });
  requestStatuses[response.status] =
    (requestStatuses[response.status] ?? 0) + 1;
  let payload = null;
  if (response.ok && response.status !== 204) payload = await response.json();
  else await response.arrayBuffer();
  return {
    status: response.status,
    retryAfter: response.headers.get("retry-after"),
    payload,
  };
}

async function login(base, credentials) {
  for (;;) {
    const { status, retryAfter, payload } = await request(base, "auth/login", {
      method: "POST",
      body: { email: credentials.email, password: credentials.password },
    });
    if (status === 200 && payload?.user?.role === "student" && payload.token) {
      return payload.token;
    }
    if (status !== 429)
      throw new Error(`Student login returned HTTP ${status}.`);
    login429++;
    const backoff = Math.max(61, Number(retryAfter) || 0) * 1000;
    if (performance.now() + backoff >= cutoff)
      throw new Error("Login throttling exhausted the run deadline.");
    await wait(backoff);
  }
}

async function prepare(base, credentials) {
  // Auth permits 20 logins per client per minute. Authenticate before the burst.
  for (let index = 0; index < credentials.length; index++) {
    if (index > 0 && index % 20 === 0) {
      emit("load.auth_progress", { authenticated: index });
      await wait(61_000);
    }
    const token = await login(base, credentials[index]);
    accounts.push({ index: index + 1, token });
  }
}

async function submit(base, labId, account) {
  account.sentAt = performance.now();
  try {
    const { status, payload } = await request(
      base,
      `labs/${labId}/submissions`,
      {
        token: account.token,
        method: "POST",
        body: { language: "cpp17", source },
      },
    );
    account.postStatus = status;
    if (status === 202 && /^sub-[a-f0-9]{32}$/.test(payload?.submissionId)) {
      account.submissionId = payload.submissionId;
    }
  } catch {
    account.postStatus = "network-or-invalid-response";
  }
}

function recordTerminal(account, result) {
  if (result.status === "completed" && verdicts.has(result.result?.verdict)) {
    account.verdict = result.result.verdict;
    account.elapsedMs = performance.now() - account.sentAt;
  }
  if (result.status === "failed") account.failed = true;
}

async function poll(base, stopAt) {
  for (;;) {
    const pending = accounts.filter(
      (account) => account.submissionId && !account.verdict && !account.failed,
    );
    if (!pending.length || performance.now() >= stopAt) return;
    await Promise.all(
      pending.map(async (account) => {
        try {
          const { status, payload } = await request(
            base,
            `submissions/${account.submissionId}`,
            { token: account.token },
          );
          if (status === 200 && payload) recordTerminal(account, payload);
        } catch {
          // GET is safe to try again at the next scheduled poll.
        }
      }),
    );
    if (
      accounts.some(
        (account) =>
          account.submissionId && !account.verdict && !account.failed,
      )
    ) {
      await wait(Math.min(pollingMs, Math.max(0, stopAt - performance.now())));
    }
  }
}

async function checkHistories(base, labId) {
  for (let offset = 0; offset < accounts.length; offset += 10) {
    await Promise.all(
      accounts.slice(offset, offset + 10).map(async (account) => {
        try {
          const { status, payload } = await request(
            base,
            `submissions?labId=${labId}`,
            { token: account.token },
          );
          if (status === 200 && Array.isArray(payload?.items)) {
            account.surplus = Math.max(0, payload.items.length - 1);
          }
        } catch {
          // Missing history reads are reported separately from confirmed duplicates.
        }
      }),
    );
  }
}

const config = await readConfig().catch(() => {
  console.error("Invalid load-test configuration. No credentials shown.");
  process.exit(1);
});
cutoff = performance.now() + runLimitMs;
let burstStarted;
let observationEnded;
let stage = "version";

try {
  const version = await request(config.base, "version");
  if (
    version.status !== 200 ||
    !/^[a-f0-9]{40}$/.test(version.payload?.commit) ||
    (process.env.EXPECTED_COMMIT &&
      version.payload.commit !== process.env.EXPECTED_COMMIT)
  ) {
    throw new Error("Could not confirm the expected deployment.");
  }
  emit("load.prepare", {
    commit: version.payload.commit,
    labId: config.labId,
    target: total,
  });
  stage = "login";
  await prepare(config.base, config.accounts);

  stage = "submit";
  burstStarted = performance.now();
  emit("load.burst", { target: accounts.length });
  await Promise.all(
    accounts.map((account) => submit(config.base, config.labId, account)),
  );
  emit("load.receipts", {
    accepted: accounts.filter(({ submissionId }) => submissionId).length,
    statuses: tally(accounts.map(({ postStatus }) => postStatus)),
  });
  stage = "poll";
  await poll(config.base, cutoff - 20_000);
  observationEnded = performance.now();
  stage = "duplicate check";
  await checkHistories(config.base, config.labId);
} catch (error) {
  emit("load.error", { stage, issue: error.message });
  process.exitCode = 1;
} finally {
  const accepted = accounts.filter(({ submissionId }) => submissionId).length;
  const completed = accounts.filter(({ verdict }) => verdict);
  const elapsed = completed.map(({ elapsedMs }) => elapsedMs);
  const historyChecks = accounts.filter(
    ({ surplus }) => surplus !== undefined,
  ).length;
  const createdTwice = accounts.reduce(
    (count, { surplus }) => count + (surplus ?? 0),
    0,
  );
  const http5xx = Object.entries(requestStatuses)
    .filter(([status]) => Number(status) >= 500)
    .reduce((sum, [, count]) => sum + count, 0);
  const sentWindowMs =
    burstStarted === undefined
      ? null
      : Math.ceil(
          Math.max(...accounts.map(({ sentAt }) => sentAt)) - burstStarted,
        );
  const failed = accounts.filter((account) => account.failed).length;
  emit("load.summary", {
    target: total,
    sent: accounts.filter(({ sentAt }) => sentAt !== undefined).length,
    sentWindowMs,
    accepted,
    completed: completed.length,
    verdicts: tally(completed.map(({ verdict }) => verdict)),
    failed,
    pending: accepted - completed.length - failed,
    rejectedOrUnconfirmed: total - accepted,
    createdTwice,
    historyChecks,
    login429,
    http5xx,
    requestStatuses,
    clientObservedP50Ms: percentile(elapsed, 0.5),
    clientObservedP95Ms: percentile(elapsed, 0.95),
    clientObservedDrainMs:
      accepted === total &&
      completed.length + failed === total &&
      observationEnded !== undefined
        ? Math.round(observationEnded - burstStarted)
        : null,
  });
  if (
    accepted !== total ||
    completed.length !== total ||
    sentWindowMs > burstLimitMs ||
    historyChecks !== total ||
    createdTwice ||
    http5xx
  )
    process.exitCode = 1;
}

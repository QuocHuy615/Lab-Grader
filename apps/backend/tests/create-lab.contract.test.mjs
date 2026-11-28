import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { createApp } from "../src/app.ts";
import { LabCreationError } from "../src/modules/labs/lab.repository.ts";

// HTTP specifications with a synthetic store; no database/network service needed.
// Assertions are unchanged from the tests-first contract. Real PostgreSQL HTTP
// persistence, rollback and restart tests live in the integration suite.
const endpoint = "/classes/class-01/labs";
const now = "2026-11-21T10:00:00.000Z";
const privateInput = "PRIVATE_TEST_INPUT_71c4\n";
const privateOutput = "PRIVATE_TEST_OUTPUT_b03a\n";
const internalDetail = "private-database-connection-detail";
const bodyLimit = 4_194_304;
const testStringLimit = 1_048_576;
const identities = new Map([
  ["test-ta", { role: "ta", classIds: ["class-01"] }],
  ["test-other-ta", { role: "ta", classIds: ["class-02"] }],
  ["test-student", { role: "student", classIds: ["class-01"] }],
  ["test-admin", { role: "admin", classIds: ["class-01"] }],
]);
for (const principal of identities.values()) principal.userId = randomUUID();

const classes = new Set(["class-01", "class-02"]);
const syntheticLabs = new Map();
function assertCanCreate(classId, actorId) {
  if (!classes.has(classId)) throw new LabCreationError("class-not-found");
  const actor = [...identities.values()].find(
    (value) => value.userId === actorId,
  );
  if (actor?.role !== "ta" || !actor.classIds.includes(classId))
    throw new LabCreationError("forbidden");
}
const labStore = {
  async assertCanCreate(classId, actorId) {
    assertCanCreate(classId, actorId);
  },
  async create(input, clock) {
    assertCanCreate(input.classId, input.actorId);
    const labId = `lab-${randomUUID()}`;
    const result = {
      labId,
      classId: input.classId,
      title: input.title,
      statement: input.statement,
      opensAt: input.opensAt,
      deadline: input.deadline,
      constraints: input.constraints.map((constraint, index) => ({
        constraintId: `C${index + 1}`,
        ...constraint,
      })),
      testCount: input.tests.length,
      limits: input.limits,
      createdAt: clock().toISOString(),
    };
    syntheticLabs.set(labId, structuredClone({ result, tests: input.tests }));
    return result;
  },
};

function validBody() {
  return {
    title: "Sorting lab",
    statement: "Read n integers and print them in ascending order.",
    opensAt: "2026-11-21T09:00:00.000Z",
    deadline: "2026-11-25T14:00:00.000Z",
    constraints: [
      { text: "Do not call `std::sort`.", deduction: 3 },
      { text: "Implement merge sort.", deduction: 4 },
    ],
    tests: [{ input: privateInput, expectedOutput: privateOutput }],
  };
}

let server;
let baseUrl;
before(async () => {
  const app = createApp({
    labs: [],
    reviews: [],
    labStore,
    now: () => new Date(now),
    authenticate: (token) => {
      if (token === "test-error") throw new Error(internalDetail);
      return identities.get(token);
    },
  });
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (!server) return;
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    server.closeAllConnections();
  });
});

async function request({
  path = endpoint,
  token = "test-ta",
  method = "POST",
  payload = validBody(),
  raw,
  headers = {},
} = {}) {
  const requestHeaders = {
    "Content-Type": "application/json",
    ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
    ...headers,
  };
  // A null header value means omit the header, rather than send the word null.
  for (const name of Object.keys(requestHeaders)) {
    if (requestHeaders[name] === null) delete requestHeaders[name];
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body:
      method === "GET" || method === "HEAD"
        ? undefined
        : (raw ?? JSON.stringify(payload)),
    signal: AbortSignal.timeout(5000),
  });
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    assert.fail(
      `Expected JSON for ${method} ${path}; got ${text.slice(0, 100)}`,
    );
  }
  return { response, body, text, path };
}

const problemTypes = new Map([
  [400, ["invalid-request", "Invalid request"]],
  [401, ["unauthenticated", "Authentication required"]],
  [403, ["forbidden", "Access denied"]],
  [404, ["not-found", "Resource not found"]],
  [405, ["method-not-allowed", "Method not allowed"]],
  [413, ["payload-too-large", "Payload too large"]],
  [415, ["unsupported-media-type", "Unsupported media type"]],
  [500, ["internal-error", "Internal server error"]],
]);

function assertPrivateDataAbsent(text) {
  for (const secret of [
    privateInput.trim(),
    privateOutput.trim(),
    internalDetail,
  ])
    assert.ok(!text.includes(secret), `Response leaked ${secret}`);
}

function assertProblem(result, status) {
  const { response, body, text, path } = result;
  assert.equal(response.status, status);
  assert.match(
    response.headers.get("content-type"),
    /^application\/problem\+json\s*;\s*charset=utf-8$/i,
  );
  assert.equal(response.headers.get("cache-control"), "no-store");
  const [code, title] = problemTypes.get(status);
  assert.equal(body.type, `urn:leetkob:problem:${code}`);
  assert.equal(body.title, title);
  assert.equal(body.status, status);
  assert.equal(typeof body.detail, "string");
  assert.ok(body.detail.trim().length > 0);
  assert.equal(body.instance, status === 500 ? "/" : path.split("?")[0]);
  if (status === 401)
    assert.equal(response.headers.get("www-authenticate"), "Bearer");
  if (status === 405) assert.equal(response.headers.get("allow"), "POST");
  if (status === 500)
    assert.equal(body.detail, "An unexpected error occurred.");
  for (const field of ["stack", "tests", "input", "expectedOutput", "token"])
    assert.ok(!Object.hasOwn(body, field), `Unexpected private field ${field}`);
  assertPrivateDataAbsent(text);
}

function assertCreated(result, input) {
  const { response, body, text } = result;
  assert.equal(response.status, 201);
  assert.match(
    response.headers.get("content-type"),
    /^application\/json\s*;\s*charset=utf-8$/i,
  );
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match(body.labId, /^lab-[a-z0-9][a-z0-9-]{0,59}$/);
  assert.equal(body.classId, "class-01");
  assert.equal(body.title, input.title.trim());
  assert.equal(body.statement, input.statement);
  assert.equal(body.opensAt, input.opensAt);
  assert.equal(body.deadline, input.deadline);
  assert.equal(body.createdAt, now);
  assert.equal(body.testCount, input.tests.length);
  assert.equal(body.constraints.length, input.constraints.length);
  for (const [index, constraint] of input.constraints.entries()) {
    const actual = body.constraints[index];
    assert.equal(actual.constraintId, `C${index + 1}`);
    assert.equal(actual.text, constraint.text.trim());
    assert.equal(actual.deduction, constraint.deduction);
  }
  assert.equal(body.limits.cpuTimeSeconds, input.limits?.cpuTimeSeconds ?? 1);
  assert.equal(body.limits.memoryLimitMb, input.limits?.memoryLimitMb ?? 256);
  // Additive public fields are allowed by the contract; secret fields are not.
  for (const field of [
    "tests",
    "input",
    "expectedOutput",
    "passwordHash",
    "token",
    "rawModelOutput",
    "verdict",
    "grade",
    "publishedAt",
  ])
    assert.ok(!Object.hasOwn(body, field), `Unexpected field ${field}`);
  assertPrivateDataAbsent(text);
}

const successCases = [
  ["defaults and a lab already open", () => {}],
  ["future opening", (b) => (b.opensAt = "2026-11-22T01:00:00.000Z")],
  ["opening exactly now", (b) => (b.opensAt = now)],
  [
    "deadline one millisecond after now",
    (b) => (b.deadline = "2026-11-21T10:00:00.001Z"),
  ],
  [
    "trim title and constraint, preserve statement",
    (b) => {
      b.title = "  Sorting lab\n";
      b.statement = " \nĐề bài tiếng Việt\n ";
      b.constraints[0].text = "  Do not call `std::sort`.\n";
    },
  ],
  [
    "empty test input and output",
    (b) => (b.tests = [{ input: "", expectedOutput: "" }]),
  ],
  ["empty limits object", (b) => (b.limits = {})],
  [
    "custom limits at minimum",
    (b) => (b.limits = { cpuTimeSeconds: 1, memoryLimitMb: 64 }),
  ],
  [
    "custom limits at maximum",
    (b) => (b.limits = { cpuTimeSeconds: 5, memoryLimitMb: 512 }),
  ],
  ["CPU only uses default memory", (b) => (b.limits = { cpuTimeSeconds: 3 })],
  ["memory only uses default CPU", (b) => (b.limits = { memoryLimitMb: 128 })],
  [
    "deductions 0, 10 and decimal hundredths; sum may exceed 10",
    (b) => {
      b.constraints = [0, 10, 0.29, 3.33].map((deduction) => ({
        text: "Use recursion.",
        deduction,
      }));
    },
  ],
  ["title at 200 Unicode code points", (b) => (b.title = "😀".repeat(200))],
  [
    "statement at 65536 Unicode code points",
    (b) => (b.statement = "😀".repeat(65_536)),
  ],
  [
    "constraint at 2000 Unicode code points",
    (b) => (b.constraints[0].text = "😀".repeat(2000)),
  ],
  [
    "50 constraints",
    (b) =>
      (b.constraints = Array.from({ length: 50 }, (_, i) => ({
        text: `Use technique ${i}.`,
        deduction: 1,
      }))),
  ],
  [
    "100 tests",
    (b) =>
      (b.tests = Array.from({ length: 100 }, () => ({
        input: "",
        expectedOutput: "",
      }))),
  ],
  [
    "individual and aggregate test byte limits inclusive",
    (b) =>
      (b.tests = [
        {
          input: "a".repeat(testStringLimit),
          expectedOutput: "b".repeat(testStringLimit),
        },
      ]),
  ],
];

for (const [name, mutate] of successCases) {
  test(`201: ${name}`, async () => {
    const payload = validBody();
    mutate(payload);
    assertCreated(await request({ payload }), payload);
  });
}

test("201: UTF-8 JSON and case-insensitive Bearer scheme", async () => {
  const payload = validBody();
  assertCreated(
    await request({
      payload,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        Authorization: "bEaReR test-ta",
      },
    }),
    payload,
  );
});

test("201: body exactly 4 MiB is accepted", async () => {
  const payload = validBody();
  const json = JSON.stringify(payload);
  const raw = json + " ".repeat(bodyLimit - Buffer.byteLength(json));
  assert.equal(Buffer.byteLength(raw), bodyLimit);
  assertCreated(await request({ raw }), payload);
});

test("201: repeated POST creates distinct labs", async () => {
  const payload = validBody();
  const first = await request({ payload });
  const second = await request({ payload });
  assertCreated(first, payload);
  assertCreated(second, payload);
  assert.notEqual(first.body.labId, second.body.labId);
});

for (const token of [null, "unknown", "expired-token", "test-ta extra"]) {
  test(`401: credential ${String(token)}`, async () => {
    assertProblem(await request({ token }), 401);
  });
}
for (const authorization of [
  "Basic test-ta",
  "Bearer",
  "Bearer test-ta trailing",
]) {
  test(`401: malformed authorization ${authorization}`, async () => {
    assertProblem(
      await request({ headers: { Authorization: authorization } }),
      401,
    );
  });
}
for (const token of ["test-student", "test-admin", "test-other-ta"]) {
  test(`403: ${token} cannot create a lab in class-01`, async () => {
    assertProblem(await request({ token }), 403);
  });
}

test("404: class does not exist", async () => {
  assertProblem(await request({ path: "/classes/class-missing/labs" }), 404);
});

for (const method of ["GET", "PUT", "PATCH", "DELETE"]) {
  test(`405: ${method} includes Allow POST before authentication`, async () => {
    assertProblem(await request({ method, token: null }), 405);
  });
}
test("405: HEAD has headers and no response body", async () => {
  const { response, text } = await request({ method: "HEAD", token: null });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("allow"), "POST");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(text, "");
});

for (const path of [
  "/Classes/class-01/labs",
  "/classes/class-01/Labs",
  `${endpoint}/`,
]) {
  test(`404: exact routing ${path}`, async () => {
    assertProblem(await request({ path }), 404);
  });
}
for (const id of [
  "INVALID",
  "class-",
  "class-%ZZ",
  "class-%2F",
  `class-${"a".repeat(61)}`,
  "class-%2530%2531",
]) {
  test(`400: invalid or double-encoded class ID ${id}`, async () => {
    assertProblem(await request({ path: `/classes/${id}/labs` }), 400);
  });
}
test("201: class ID is decoded once", async () => {
  const payload = validBody();
  assertCreated(
    await request({ path: "/classes/class-%30%31/labs", payload }),
    payload,
  );
});
for (const query of ["?page=1", "?role=ta", "?classId=class-02", "?x=1&x=2"]) {
  test(`400: query rejected ${query}`, async () => {
    assertProblem(await request({ path: endpoint + query }), 400);
  });
}

for (const [name, headers] of [
  ["missing Content-Type", { "Content-Type": null }],
  ["text/plain", { "Content-Type": "text/plain" }],
  [
    "non-UTF-8 charset",
    { "Content-Type": "application/json; charset=iso-8859-1" },
  ],
  ["compressed content", { "Content-Encoding": "gzip" }],
]) {
  test(`415: ${name}`, async () => {
    assertProblem(await request({ headers }), 415);
  });
}
test("201: identity content encoding", async () => {
  const payload = validBody();
  assertCreated(
    await request({ payload, headers: { "Content-Encoding": "identity" } }),
    payload,
  );
});
test("413: body one byte above 4 MiB", async () => {
  const json = JSON.stringify(validBody());
  const raw = json + " ".repeat(bodyLimit + 1 - Buffer.byteLength(json));
  assertProblem(await request({ raw }), 413);
});
for (const raw of [
  "",
  "{",
  '{"title":',
  "null",
  "[]",
  '"text"',
  "42",
  "true",
]) {
  test(`400: malformed JSON or non-object root ${JSON.stringify(raw)}`, async () => {
    assertProblem(await request({ raw }), 400);
  });
}

const invalidBodies = [];
for (const field of [
  "title",
  "statement",
  "opensAt",
  "deadline",
  "constraints",
  "tests",
]) {
  invalidBodies.push([`missing ${field}`, (b) => delete b[field]]);
  invalidBodies.push([`null ${field}`, (b) => (b[field] = null)]);
}
for (const [field, values] of [
  ["title", ["", " \n\t", 42, "😀".repeat(201)]],
  ["statement", ["", " \n\t", false, "a".repeat(65_537)]],
  [
    "constraints",
    [
      {},
      [],
      Array.from({ length: 51 }, () => ({
        text: "Use recursion.",
        deduction: 1,
      })),
    ],
  ],
  [
    "tests",
    [
      {},
      [],
      Array.from({ length: 101 }, () => ({ input: "", expectedOutput: "" })),
    ],
  ],
  ["limits", [null, [], 1]],
]) {
  for (const [index, value] of values.entries())
    invalidBodies.push([
      `${field} invalid value #${index + 1}`,
      (b) => (b[field] = value),
    ]);
}
for (const field of [
  "classId",
  "labId",
  "createdBy",
  "publishedAt",
  "role",
  "classIds",
  "verdict",
  "grade",
  "unexpected",
]) {
  invalidBodies.push([
    `unknown root field ${field}`,
    (b) => (b[field] = "forged"),
  ]);
}
for (const field of ["opensAt", "deadline"]) {
  for (const value of [
    "not-a-date",
    "2026-11-22",
    "2026-11-22T01:00:00Z",
    "2026-11-22T01:00:00.000+00:00",
    "2026-02-30T01:00:00.000Z",
    "2027-02-29T01:00:00.000Z",
    "2026-11-22T24:00:00.000Z",
    123,
  ]) {
    invalidBodies.push([
      `${field} timestamp ${value}`,
      (b) => (b[field] = value),
    ]);
  }
}
invalidBodies.push(
  ["deadline equals now", (b) => (b.deadline = now)],
  ["deadline before now", (b) => (b.deadline = "2026-11-21T09:59:59.999Z")],
  [
    "deadline equals opening",
    (b) => (b.deadline = b.opensAt = "2026-11-22T00:00:00.000Z"),
  ],
  ["deadline before opening", (b) => (b.opensAt = "2026-11-26T00:00:00.000Z")],
);
for (const value of [
  null,
  [],
  "constraint",
  {},
  { text: "Use recursion." },
  { deduction: 1 },
]) {
  invalidBodies.push([
    `invalid constraint object ${JSON.stringify(value)}`,
    (b) => (b.constraints[0] = value),
  ]);
}
for (const value of [null, "", " \n", 1, "😀".repeat(2001)]) {
  invalidBodies.push([
    `invalid constraint text length/type ${typeof value}:${typeof value === "string" ? value.length : value}`,
    (b) => (b.constraints[0].text = value),
  ]);
}
for (const value of [null, "3", -0.01, 10.01, 0.001, 3.333, true]) {
  invalidBodies.push([
    `invalid deduction ${value}`,
    (b) => (b.constraints[0].deduction = value),
  ]);
}
for (const field of ["constraintId", "checkerType", "command"]) {
  invalidBodies.push([
    `unknown constraint field ${field}`,
    (b) => (b.constraints[0][field] = "forged"),
  ]);
}
for (const value of [
  null,
  [],
  "test",
  {},
  { input: "" },
  { expectedOutput: "" },
]) {
  invalidBodies.push([
    `invalid test object ${JSON.stringify(value)}`,
    (b) => (b.tests[0] = value),
  ]);
}
for (const field of ["input", "expectedOutput"]) {
  for (const value of [null, 42, false])
    invalidBodies.push([
      `${field} is ${value}`,
      (b) => (b.tests[0][field] = value),
    ]);
  invalidBodies.push([
    `${field} over UTF-8 byte limit`,
    (b) => (b.tests[0][field] = "é".repeat(testStringLimit / 2 + 1)),
  ]);
}
invalidBodies.push(
  ["unknown test field", (b) => (b.tests[0].testId = "forged")],
  [
    "combined test data over 2 MiB",
    (b) =>
      (b.tests = [
        {
          input: "a".repeat(testStringLimit),
          expectedOutput: "b".repeat(testStringLimit),
        },
        { input: "x", expectedOutput: "" },
      ]),
  ],
);
for (const [field, values] of [
  ["cpuTimeSeconds", [null, "1", 0, 6, 1.5]],
  ["memoryLimitMb", [null, "256", 63, 513, 64.5]],
]) {
  for (const value of values)
    invalidBodies.push([
      `invalid limit ${field}=${value}`,
      (b) => (b.limits = { [field]: value }),
    ]);
}
for (const field of [
  "command",
  "environment",
  "mounts",
  "network",
  "wallTimeSeconds",
]) {
  invalidBodies.push([
    `unknown/unsafe limit ${field}`,
    (b) => (b.limits = { [field]: "forged" }),
  ]);
}
for (const [name, mutate] of invalidBodies) {
  test(`400: ${name}`, async () => {
    const payload = validBody();
    mutate(payload);
    assertProblem(await request({ payload }), 400);
  });
}
test("400: numeric overflow is not a finite deduction", async () => {
  const raw = JSON.stringify(validBody()).replace(
    '"deduction":3',
    '"deduction":1e400',
  );
  assert.ok(raw.includes("1e400"));
  assertProblem(await request({ raw }), 400);
});

test("400: malformed UTF-8 is rejected rather than replaced inside valid JSON", async () => {
  const json = Buffer.from(JSON.stringify(validBody()));
  const start = json.indexOf(Buffer.from("Sorting lab"));
  const raw = Buffer.concat([
    json.subarray(0, start),
    Buffer.from([0xc3, 0x28]),
    json.subarray(start + Buffer.byteLength("Sorting lab")),
  ]);
  const before = syntheticLabs.size;
  assertProblem(await request({ raw }), 400);
  assert.equal(syntheticLabs.size, before);
});

const precedenceCases = [
  [
    "authentication before invalid ID and JSON",
    { token: null, path: "/classes/INVALID/labs", raw: "{" },
    401,
  ],
  [
    "role before invalid ID and JSON",
    { token: "test-student", path: "/classes/INVALID/labs", raw: "{" },
    403,
  ],
  [
    "authentication before malformed percent encoding",
    { token: null, path: "/classes/class-%ZZ/labs" },
    401,
  ],
  [
    "role before malformed percent encoding",
    { token: "test-admin", path: "/classes/class-%ZZ/labs" },
    403,
  ],
  [
    "query before class lookup",
    { path: "/classes/class-missing/labs?x=1" },
    400,
  ],
  [
    "missing class before malformed JSON",
    { path: "/classes/class-missing/labs", raw: "{" },
    404,
  ],
  [
    "ownership before malformed JSON",
    { token: "test-other-ta", raw: "{" },
    403,
  ],
  [
    "ownership before media type",
    { token: "test-other-ta", headers: { "Content-Type": "text/plain" } },
    403,
  ],
  [
    "authentication before oversized payload",
    { token: null, raw: " ".repeat(bodyLimit + 1) },
    401,
  ],
  [
    "media type before malformed JSON",
    { headers: { "Content-Type": "text/plain" }, raw: "{" },
    415,
  ],
];
for (const [name, options, status] of precedenceCases) {
  test(`precedence: ${name}`, async () => {
    assertProblem(await request(options), status);
  });
}

test("500: unexpected authentication failure hides internals; server stays available", async () => {
  assertProblem(await request({ token: "test-error" }), 500);
  assertProblem(await request({ token: null }), 401);
});

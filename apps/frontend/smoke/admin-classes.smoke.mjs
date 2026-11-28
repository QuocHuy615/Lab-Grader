// Opt-in UI smoke: real Vite/Chrome, synthetic loopback API, no screenshots.
import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { mkdtemp, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { promisify, stripVTControlCharacters } from "node:util";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const candidates = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);
let executable;
for (const file of candidates)
  try {
    await access(file);
    executable = file;
    break;
  } catch {
    /* Try the next locally installed browser. */
  }
assert(
  executable,
  "Install Chrome or set CHROME_PATH for the optional UI smoke.",
);
let role = "admin",
  mode = "ok",
  tas = [],
  posts = 0,
  adminRequests = 0;
const classroom = () => ({
  classId: "class-a",
  name: "Lớp kiểm thử quản trị",
  taCount: tas.length,
});
const api = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  let status = 200,
    value;
  if (url.pathname === "/auth/me") {
    status = role ? 200 : 401;
    value = role
      ? {
          userId: "synthetic-user",
          email: `${role}@example.test`,
          role,
          classIds: [],
        }
      : {};
  } else if (url.pathname.startsWith("/admin/")) {
    adminRequests++;
    if (role !== "admin" || mode === "denied") {
      status = 403;
      value = {};
    } else if (url.pathname === "/admin/classes")
      value = { items: [classroom()], nextCursor: null };
    else if (url.pathname === "/admin/classes/class-a") value = classroom();
    else if (
      url.pathname === "/admin/classes/class-a/tas" &&
      req.method === "GET"
    )
      value = { items: tas, nextCursor: null };
    else if (
      url.pathname === "/admin/classes/class-a/tas" &&
      req.method === "POST"
    ) {
      posts++;
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { email } = JSON.parse(Buffer.concat(chunks).toString());
      if (mode === "failure") {
        status = 503;
        value = {};
      } else if (email === "missing@example.test") {
        status = 404;
        value = {};
      } else {
        const old = tas.find((ta) => ta.email === email);
        const ta = old ?? {
          userId: "synthetic-ta",
          email,
          assignedAt: "2026-11-24T00:00:00.000Z",
        };
        if (!old) tas.push(ta);
        status = old ? 200 : 201;
        value = { classId: "class-a", ta, added: !old };
      }
    } else {
      status = 404;
      value = {};
    }
  } else {
    status = 404;
    value = {};
  }
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(value));
}).listen(0, "127.0.0.1");
await once(api, "listening");
const profile = await mkdtemp(join(tmpdir(), "leetkob-admin-ui-"));
const vite = spawn(
  process.execPath,
  [
    join(root, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "0",
  ],
  {
    cwd: join(root, "apps/frontend"),
    env: {
      ...process.env,
      VITE_API_BASE_URL: "/api",
      DEV_API_TARGET: `http://127.0.0.1:${api.address().port}`,
    },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let chrome,
  ws,
  sequence = 0;
const pending = new Map();
const send = (method, params = {}, sessionId) =>
  new Promise((resolveCall, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP timeout: ${method}`));
    }, 10000);
    pending.set(id, {
      resolve: (result) => {
        clearTimeout(timer);
        resolveCall(result);
      },
      reject: (error) => {
        clearTimeout(timer);
        reject(error);
      },
    });
    ws.send(
      JSON.stringify({
        id,
        method,
        params,
        ...(sessionId ? { sessionId } : {}),
      }),
    );
  });
async function outputMatch(child, stream, pattern) {
  return new Promise((resolveMatch, reject) => {
    let output = "";
    const timer = setTimeout(
      () => reject(new Error("Browser/server startup timed out")),
      20000,
    );
    child[stream].on("data", (chunk) => {
      output += stripVTControlCharacters(chunk.toString());
      const match = pattern.exec(output);
      if (match) {
        clearTimeout(timer);
        resolveMatch(match[1]);
      }
    });
    child.once("exit", () => {
      clearTimeout(timer);
      reject(new Error("Browser/server exited before startup"));
    });
  });
}
try {
  const origin = await outputMatch(
    vite,
    "stdout",
    /(http:\/\/127\.0\.0\.1:\d+)/,
  );
  chrome = spawn(
    executable,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] },
  );
  const endpoint = await outputMatch(
    chrome,
    "stderr",
    /DevTools listening on (ws:\/\/[^\s]+)/,
  );
  ws = new WebSocket(endpoint);
  await once(ws, "open");
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    const call = pending.get(message.id);
    if (call) {
      pending.delete(message.id);
      if (message.error) call.reject(new Error(message.error.message));
      else call.resolve(message.result);
    }
  });
  const { targetId } = await send("Target.createTarget", {
    url: "about:blank",
  });
  const { sessionId } = await send("Target.attachToTarget", {
    targetId,
    flatten: true,
  });
  const command = (method, params) => send(method, params, sessionId);
  await command("Page.enable");
  await command("Runtime.enable");
  await command("Page.addScriptToEvaluateOnNewDocument", {
    source: `sessionStorage.setItem('leetkob.session.v1',JSON.stringify({token:'${"a".repeat(43)}',expiresAt:'${new Date(Date.now() + 3600000).toISOString()}'}));`,
  });
  const evaluate = async (expression) => {
    const result = await command("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };
  async function wait(expression) {
    const until = Date.now() + 12000;
    while (Date.now() < until) {
      if (await evaluate(expression)) return;
      await delay(100);
    }
    throw new Error(`UI assertion timed out: ${expression}`);
  }
  const textHas = (text) =>
    `document.body.innerText.includes(${JSON.stringify(text)})`;
  const navigate = async (path) =>
    command("Page.navigate", { url: origin + path });
  async function assign(email) {
    await wait(
      "!!document.querySelector('#class-ta-email') && !document.querySelector('#class-ta-email').disabled",
    );
    await evaluate(
      `(()=>{const el=document.querySelector('#class-ta-email');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(email)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`,
    );
    await wait("!document.querySelector('button[type=submit]')?.disabled");
    await evaluate("document.querySelector('form').requestSubmit()");
  }
  await navigate("/admin/classes");
  await wait(textHas("Lớp kiểm thử quản trị"));
  assert(
    await evaluate(
      "!!document.querySelector('a[aria-label=\"Phân công trợ giảng\"]')",
    ),
  );
  await evaluate(
    "document.querySelector('a[href=\"/admin/classes/class-a\"]').click()",
  );
  await wait(textHas("Lớp chưa có trợ giảng"));
  await assign("missing@example.test");
  await wait(textHas("Không tìm thấy lớp hoặc tài khoản trợ giảng"));
  await wait(
    "!!document.querySelector('#class-ta-email') && !document.querySelector('#class-ta-email').disabled",
  );
  await assign("ta@example.test");
  await wait(textHas("Đã phân công ta@example.test"));
  assert(
    await evaluate(
      "document.querySelector('tbody').innerText.includes('ta@example.test')",
    ),
  );
  await wait(textHas("1 trợ giảng được phân công"));
  await assign("ta@example.test");
  await wait(textHas("đã được phân công vào lớp này"));
  assert.equal(tas.length, 1);
  mode = "failure";
  const before = posts;
  await assign("second@example.test");
  await wait(textHas("Chưa xác nhận được kết quả phân công"));
  await delay(300);
  assert.equal(posts, before + 1, "No automatic POST retry");
  mode = "ok";
  await command("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  assert(
    await evaluate("document.documentElement.scrollWidth<=window.innerWidth"),
    "No horizontal overflow at 390px",
  );
  mode = "denied";
  await navigate("/admin/classes/class-a");
  await wait(textHas("Bạn không có quyền"));
  assert(await evaluate("!document.querySelector('#class-ta-email')"));
  mode = "ok";
  role = "student";
  const adminBefore = adminRequests;
  await navigate("/admin/classes");
  await wait(textHas("Chỉ dành cho quản trị viên"));
  assert.equal(
    adminRequests,
    adminBefore,
    "Student UI must not request admin data",
  );
  assert(
    await evaluate(
      "!document.querySelector('a[aria-label=\"Phân công trợ giảng\"]')",
    ),
  );
  role = null;
  await navigate("/admin/classes");
  await wait(textHas("Đăng nhập để quản lý lớp"));
  console.log(
    "PASS: admin navigation, empty roster, invalid account, assignment/count refresh, duplicate, no POST retry, mobile layout, revoked role, student/anonymous gate; synthetic API only.",
  );
} finally {
  try {
    if (ws?.readyState === WebSocket.OPEN) await send("Browser.close");
  } catch {
    /* Browser.close may disconnect before acknowledging. */
  }
  ws?.close();
  for (const child of [vite, chrome].filter(Boolean))
    if (child.exitCode === null) {
      if (process.platform === "win32")
        await promisify(execFile)(
          "taskkill",
          ["/PID", String(child.pid), "/T", "/F"],
          { windowsHide: true },
        ).catch(() => {});
      else child.kill();
    }
  await new Promise((resolveClose) => api.close(resolveClose));
  assert(resolve(profile).startsWith(join(tmpdir(), "leetkob-admin-ui-")));
  await rm(profile, {
    recursive: true,
    force: true,
    maxRetries: 3,
    retryDelay: 200,
  });
}

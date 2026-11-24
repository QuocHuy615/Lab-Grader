import assert from "node:assert/strict";
import { test } from "node:test";
import { loginDestination } from "../../frontend/src/features/auth/login.destination.ts";
test("login preserves the class/lab/submission the user wanted to open", () => {
  for (const role of ["student", "ta"])
    for (const path of [
      "/classes",
      "/classes/class-a",
      "/labs",
      "/labs/lab-a",
      "/submissions?labId=lab-a",
    ])
      assert.equal(loginDestination(role, path), path);
  assert.equal(
    loginDestination("ta", "/labs/new?classId=class-a"),
    "/labs/new?classId=class-a",
  );
});
test("login rejects external or malformed redirects and role-only pages", () => {
  for (const role of ["student", "ta"])
    for (const path of [
      undefined,
      null,
      {},
      "https://evil.test",
      "//evil.test",
      "/\\evil.test",
      "/labs/lab-a#evil",
      "/classes\n",
      "javascript:alert(1)",
    ])
      assert.equal(
        loginDestination(role, path),
        role === "student" ? "/classes" : "/labs",
      );
  assert.equal(loginDestination("student", "/labs/new"), "/classes");
  assert.equal(loginDestination("student", "/reviews"), "/classes");
  assert.equal(loginDestination("admin", "/classes"), "/");
});

test("admin login returns only to permitted class-management pages", () => {
  for (const path of ["/admin/classes", "/admin/classes/class-a"])
    assert.equal(loginDestination("admin", path), path);
  for (const path of [
    "/admin/classes?role=admin",
    "//evil.test",
    "/admin/classes/../labs",
    "/admin/classes/class-a#x",
  ])
    assert.equal(loginDestination("admin", path), "/");
  for (const role of ["ta", "student"])
    assert.notEqual(loginDestination(role, "/admin/classes"), "/admin/classes");
});

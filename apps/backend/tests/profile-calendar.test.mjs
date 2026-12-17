import assert from "node:assert/strict";
import test from "node:test";
import {
  deadlineTime,
  monthGrid,
  shiftMonth,
  vietnamDay,
} from "../../frontend/src/features/profile/calendar.ts";
import { loginDestination } from "../../frontend/src/features/auth/login.destination.ts";

test("deadlines use the calendar day and time in Vietnam at a UTC month boundary", () => {
  assert.equal(vietnamDay(new Date("2026-12-31T16:59:00Z")), "2026-12-31");
  assert.equal(vietnamDay(new Date("2026-12-31T17:00:00Z")), "2027-01-01");
  assert.equal(deadlineTime("2026-12-31T17:00:00Z"), "00:00");
});

test("month navigation crosses years and the Monday-first grid includes leap day", () => {
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2027-01", -1), "2026-12");
  const february = monthGrid("2024-02");
  assert.equal(february.leading, 3);
  assert.equal(february.days.length, 29);
  assert.equal(february.days.at(-1).key, "2024-02-29");
});

test("profile is a permitted return destination for every signed-in role", () => {
  for (const role of ["admin", "ta", "student"]) {
    assert.equal(loginDestination(role, "/profile"), "/profile");
    assert.notEqual(loginDestination(role, "//profile"), "//profile");
  }
});

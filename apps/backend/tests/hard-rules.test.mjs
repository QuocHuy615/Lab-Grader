import assert from "node:assert/strict";
import { test } from "node:test";
import { checkHardRules } from "../src/checker/hard-rules.ts";

const constraints = [
  { constraintId: "C1", text: "Do not call `std::sort`." },
  { constraintId: "C2", text: "Implement merge sort." },
];
const source = "// std::sort is banned\r\nstd::sort(a, a+n);\r\n";
const facts = {
  references: [{ name: "std::sort", line: 2, call: true }],
  includes: [],
  uncertainCalls: false,
};
test("unqualified bans match resolved member names, qualified bans stay exact", () => {
  const report = checkHardRules(
    "auto it = text.rbegin();",
    [{ constraintId: "C", text: "Do not use `rbegin`." }],
    {
      ...facts,
      references: [{ name: "std::basic_string::rbegin", line: 1, call: true }],
    },
  );
  assert.equal(report.decisions[0].verdict, "violation");
});
for (const keyword of ["for", "while", "do", "goto"])
  test(`structural ${keyword} facts decide keyword bans`, () => {
    const report = checkHardRules(
      "statement",
      [{ constraintId: "C", text: `Do not use \`${keyword}\`.` }],
      {
        ...facts,
        references: [{ name: keyword, line: 1, call: false }],
      },
    );
    assert.equal(report.decisions[0].verdict, "violation");
  });
test("ban decisions use resolved declarations and original evidence, semantic IDs stay separate", () => {
  assert.deepEqual(checkHardRules(source, constraints, facts), {
    decisions: [
      {
        constraintId: "C1",
        verdict: "violation",
        reason: "banned-symbol",
        evidence: [{ line: 2, text: "std::sort(a, a+n);" }],
      },
    ],
    semantic: ["C2"],
  });
});
for (const name of ["mine::sort", "std::swap", "sort"])
  test(`resolved ${name} does not violate std::sort ban`, () => {
    assert.equal(
      checkHardRules(source, constraints, {
        ...facts,
        references: [{ name, line: 2, call: true }],
      }).decisions[0].verdict,
      "pass",
    );
  });
test("comments, strings and unrelated includes do not become references", () => {
  assert.equal(
    checkHardRules('// std::sort\nconst char*s="std::sort";', constraints, {
      ...facts,
      references: [],
      includes: [{ name: "algorithm", line: 1 }],
    }).decisions[0].verdict,
    "pass",
  );
});
test("uses include address taking, calls do not", () => {
  const f = {
    ...facts,
    references: [{ name: "std::sort", line: 2, call: false }],
  };
  assert.equal(
    checkHardRules(source, constraints, f).decisions[0].verdict,
    "pass",
  );
  assert.equal(
    checkHardRules(
      source,
      [{ constraintId: "C1", text: "Do not use `std::sort`." }],
      f,
    ).decisions[0].verdict,
    "violation",
  );
});
test("multiple banned names produce one decision with deduplicated ordered evidence", () => {
  const r = checkHardRules(
    source,
    [
      {
        constraintId: "C1",
        text: "Do not use `std::sort` or `std::stable_sort`.",
      },
    ],
    { ...facts, references: [...facts.references, ...facts.references] },
  );
  assert.equal(r.decisions.length, 1);
  assert.equal(r.decisions[0].evidence.length, 1);
});
test("header bans use actual includes", () => {
  const r = checkHardRules(
    "#include <algorithm>",
    [{ constraintId: "C1", text: "Do not use `<algorithm>`." }],
    { ...facts, references: [], includes: [{ name: "algorithm", line: 1 }] },
  );
  assert.equal(r.decisions[0].verdict, "violation");
});
for (const text of ["Do not use sorting.", "Do not call `std::sort(`."])
  test(`unsupported ban remains unsure: ${text}`, () => {
    const r = checkHardRules(source, [{ constraintId: "C1", text }], facts);
    assert.equal(r.decisions[0].verdict, "unsure");
    assert.deepEqual(r.semantic, []);
  });
test("missing analysis and unresolved calls cannot silently pass", () => {
  assert.equal(
    checkHardRules(source, constraints, undefined).decisions[0].verdict,
    "unsure",
  );
  assert.equal(
    checkHardRules(source, constraints, {
      ...facts,
      references: [],
      uncertainCalls: true,
    }).decisions[0].verdict,
    "unsure",
  );
});
test("out-of-range or malformed analyzer data cannot create evidence or pass", () => {
  for (const bad of [
    { ...facts, references: [{ name: "std::sort", line: 999, call: true }] },
    { ...facts, extra: true },
    { ...facts, uncertainCalls: "false" },
  ])
    assert.equal(
      checkHardRules(source, constraints, bad).decisions[0].verdict,
      "unsure",
    );
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { createDockerSandboxDriver } from "../src/judge/docker.driver.ts";
import { createSourcePreparer } from "../src/checker/source-preparation.ts";
for (const [name, source, hidden, kept] of [
  [
    "comments and identity",
    "// student 23120001\r\n/* private\nidentity */int main(){}",
    ["23120001", "private", "identity"],
    ["int main(){}"],
  ],
  [
    "strings raw strings and digit separators",
    'const char*s="// keep";auto r=R"tag(/* keep */)tag";int n=1\'000; // remove',
    ["remove"],
    ["// keep", "/* keep */", "1'000"],
  ],
  [
    "line spliced comment",
    "// remove\\\nidentity\nint main(){}",
    ["remove", "identity"],
    ["int main(){}"],
  ],
  [
    "unicode comment",
    "/* tên sinh viên */\nint main(){}",
    ["sinh", "viên"],
    ["int main(){}"],
  ],
])
  test(`comment tokens: ${name}`, async () => {
    const driver = createDockerSandboxDriver();
    try {
      const image = await driver.resolveImage("leetkob-judge:cpp17");
      const clean = await createSourcePreparer(driver, image)(
        source,
        new AbortController().signal,
      );
      assert.ok(clean);
      for (const s of hidden) assert.ok(!clean.code.includes(s));
      for (const s of kept) assert.ok(clean.code.includes(s));
      assert.equal(
        clean.code.split(/\r\n|\n|\r/).length,
        source.split(/\r\n|\n|\r/).length,
      );
    } finally {
      await driver.close();
    }
  });

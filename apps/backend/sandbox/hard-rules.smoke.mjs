import assert from "node:assert/strict";
import { test } from "node:test";
import { createDockerSandboxDriver } from "../src/judge/docker.driver.ts";
import { createHardRuleChecker } from "../src/checker/hard-rules.service.ts";
const cases = [
  [
    "direct call",
    "#include <algorithm>\nint main(){int a[2]={};std::sort(a,a+2);}",
    "violation",
    2,
  ],
  [
    "own namespace",
    "namespace mine {void sort(int*,int*){}}\nint main(){int a[2];mine::sort(a,a+2);}",
    "pass",
  ],
  [
    "comments strings and algorithm for swap",
    '#include <algorithm>\n// std::sort(a,a+n);\nint main(){const char*s="std::sort";int a=1,b=2;std::swap(a,b);}',
    "pass",
  ],
  [
    "using namespace",
    "#include <algorithm>\nusing namespace std;int main(){int a[2];sort(a,a+2);}",
    "violation",
    2,
  ],
  [
    "namespace alias",
    "#include <algorithm>\nnamespace st=std;int main(){int a[2];st::sort(a,a+2);}",
    "violation",
    2,
  ],
  [
    "macro expansion",
    "#include <algorithm>\n#define ORDER std::sort\nint main(){int a[2];ORDER(a,a+2);}",
    "violation",
    3,
  ],
  [
    "disabled code",
    "#include <algorithm>\n#if 0\nvoid f(){std::sort(a,a+n);}\n#endif\nint main(){}",
    "pass",
  ],
  ["analysis errors", "this is not C++", "unsure"],
  [
    "physical line despite line directive",
    '#include <algorithm>\n#line 999 "fake"\nint main(){int a[2];std::sort(a,a+2);}',
    "violation",
    3,
  ],
];
for (const [name, source, verdict, line] of cases)
  test(`real AST: ${name}`, async () => {
    const driver = createDockerSandboxDriver();
    try {
      const image = await driver.resolveImage("leetkob-judge:cpp17");
      const result = await createHardRuleChecker(driver, image)(
        source,
        [{ constraintId: "C1", text: "Do not call `std::sort`." }],
        new AbortController().signal,
      );
      assert.equal(result.decisions[0].verdict, verdict);
      if (line)
        assert.deepEqual(result.decisions[0].evidence, [
          { line, text: source.split("\n")[line - 1] },
        ]);
    } finally {
      await driver.close();
    }
  });

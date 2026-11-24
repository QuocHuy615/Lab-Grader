# Hard rules — version 1

Only an AC submission enters constraint checking. Ban-list text starts with
`Do not use` or `Do not call` and contains banned C++ names in backticks. Names
are qualified identifiers (optionally beginning with `::`) or `<header>` names.
An unqualified banned name also matches the final component of a resolved name;
qualified bans still match exactly. Loop/goto keywords refer to AST statement
nodes, not text. Standard inline namespaces are omitted from resolved names.
Canonical class/struct/enum declarations are recorded alongside alias references,
so constructing std::string also counts as using its std::basic_string type.
Other constraints remain semantic and are not decided by these rules. Unsupported
ban syntax yields `unsure`, never a guessed pass or a model call.

A trusted libclang helper parses original C++17 inside a fresh compile-policy
container, under CPU, memory, wall, PID and output limits. No submitted code runs
on the host. It reports resolved reference/call targets and actual include
directives, with original physical source lines. Comments and string literals
are not references. Namespace aliases and using declarations resolve to the
declaration's semantic namespace; a student's own namespaced sort stays distinct
from std::sort. Merely including algorithm is not using std::sort.

`Do not use` checks references; `Do not call` checks calls. Taking the address of
a banned function is a use. Unresolved indirect calls prevent a confident call
pass. Header bans check include directives, not text in comments or strings.
Clang diagnostics at error severity, invalid helper output, timeout or bounded
analysis failure yield unsure. External cancellation and Docker cleanup failures
remain worker infrastructure failures. Analysis never executes macros or code;
the preprocessor reads only the isolated image/work filesystem.

Each constraint has at most one result: pass, violation or unsure, fixed reason,
and evidence `{line,text}` copied from the original submission. A violation must
have matching evidence. Multiple occurrences do not create multiple deductions.
The report contains hard-rule decisions and semantic constraint IDs separately;
no amount, grade or publication action belongs in it. Hard-decided IDs must never
be sent to the model adapter. The [Gemini semantic checker](semantic-checker.md)
now consumes only semantic IDs after this report is produced.

The worker persists the report atomically with its fenced judge completion.
Student receipt/API shapes remain unchanged (FAQ-08). This is internal evidence
for a future TA review integration, not a published mark. Existing results without
a report require rechecking before constraint review; no evidence is invented.

Source: local class brief section 3, PA3 criterion 3 and FAQ-08/09/11.
Implementation reference: [libclang cursors and resolved declarations](https://clang.llvm.org/doxygen/group__CINDEX__CURSOR__MANIP.html).

Tests include comment/string/header traps, own namespaces, aliases, using, macros,
multiple bans, exact physical evidence lines, uncertainty and AC-only orchestration.
The official dev set is preserved separately in eval/official. Synthetic AST
tests are distinct from the standalone checker's full dataset evaluation.

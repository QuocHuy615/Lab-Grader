// Trusted test fixture for subprocess transport. Never executes student code.
const [mode, ...args] = process.argv.slice(2);
if (mode === "args") process.stdout.write(JSON.stringify(args));
else if (mode === "echo") {
  for await (const chunk of process.stdin) process.stdout.write(chunk);
} else if (mode === "fail") {
  process.stderr.write("SYNTHETIC_PRIVATE_DIAGNOSTIC");
  process.exitCode = 17;
} else if (mode === "flood") {
  const chunk = Buffer.alloc(65536, 120);
  setInterval(() => {
    process.stdout.write(chunk);
    process.stderr.write(chunk);
  }, 1);
} else if (mode === "hang") setInterval(() => {}, 1000);
else if (mode === "close-input") process.exit(0);
else throw new Error("Unknown transport fixture mode.");

import type { CreateLabBody } from "./lab.types.js";

export class LabValidationError extends Error {
  constructor(
    message = "Request body does not match the create-lab contract.",
  ) {
    super(message);
    this.name = "LabValidationError";
  }
}

function object(
  value: unknown,
  allowed: readonly string[],
  required: readonly string[],
) {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new LabValidationError();
  if (
    Object.keys(value).some((key) => !allowed.includes(key)) ||
    required.some((key) => !Object.hasOwn(value, key))
  )
    throw new LabValidationError();
  return value as Record<string, unknown>;
}

function text(value: unknown, max: number, trim: boolean) {
  if (typeof value !== "string") throw new LabValidationError();
  const result = trim ? value.trim() : value;
  if (!result.trim() || [...result].length > max)
    throw new LabValidationError();
  return result;
}

function timestamp(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
  )
    throw new LabValidationError(
      "Timestamps must be valid UTC calendar dates with milliseconds.",
    );
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value)
    throw new LabValidationError(
      "Timestamps must be valid UTC calendar dates with milliseconds.",
    );
  return value;
}

function integer(value: unknown, min: number, max: number): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < min ||
    value > max
  )
    throw new LabValidationError();
  return value;
}

function testText(value: unknown): string {
  if (typeof value !== "string" || Buffer.byteLength(value, "utf8") > 1_048_576)
    throw new LabValidationError(
      "Test data exceeds the allowed size or has the wrong type.",
    );
  return value;
}

export function validateCreateLabPath(classId: string, originalUrl: string) {
  if (!/^class-[a-z0-9][a-z0-9-]{0,59}$/.test(classId))
    throw new LabValidationError(
      "classId must match class-[a-z0-9][a-z0-9-]{0,59}.",
    );
  if (
    [...new URL(originalUrl, "http://localhost").searchParams.keys()].length !==
    0
  )
    throw new LabValidationError("Query parameters are not accepted.");
}

export function validateCreateLabBody(
  value: unknown,
  now: Date,
): CreateLabBody {
  const fields = [
    "title",
    "statement",
    "opensAt",
    "deadline",
    "constraints",
    "tests",
  ];
  const body = object(value, [...fields, "limits", "maxScore"], fields);
  const title = text(body.title, 200, true);
  const statement = text(body.statement, 65_536, false);
  const opensAt = timestamp(body.opensAt);
  const deadline = timestamp(body.deadline);
  let maxScore = 10;
  if (body.maxScore !== undefined) {
    if (
      typeof body.maxScore !== "number" ||
      !Number.isFinite(body.maxScore) ||
      body.maxScore < 1 ||
      body.maxScore > 100 ||
      Math.round(body.maxScore * 100) / 100 !== body.maxScore
    ) {
      throw new LabValidationError(
        "maxScore must be a finite number from 1 to 100 in hundredths.",
      );
    }
    maxScore = body.maxScore;
  }
  if (
    Date.parse(deadline) <= Date.parse(opensAt) ||
    Date.parse(deadline) <= now.getTime()
  )
    throw new LabValidationError(
      "deadline must be after opensAt and server validation time.",
    );

  if (
    !Array.isArray(body.constraints) ||
    body.constraints.length < 1 ||
    body.constraints.length > 50
  )
    throw new LabValidationError("Provide between 1 and 50 constraints.");
  const constraints = body.constraints.map((item) => {
    const constraint = object(
      item,
      ["text", "deduction"],
      ["text", "deduction"],
    );
    const deduction = constraint.deduction;
    if (
      typeof deduction !== "number" ||
      !Number.isFinite(deduction) ||
      deduction < 0 ||
      deduction > 10 ||
      Math.round(deduction * 100) / 100 !== deduction
    )
      throw new LabValidationError(
        "Deduction must be from 0 to 10 in hundredths.",
      );
    return { text: text(constraint.text, 2000, true), deduction };
  });

  if (
    !Array.isArray(body.tests) ||
    body.tests.length < 1 ||
    body.tests.length > 100
  )
    throw new LabValidationError("Provide between 1 and 100 tests.");
  let totalBytes = 0;
  const tests = body.tests.map((item) => {
    const testCase = object(
      item,
      ["input", "expectedOutput"],
      ["input", "expectedOutput"],
    );
    const input = testText(testCase.input);
    const expectedOutput = testText(testCase.expectedOutput);
    totalBytes +=
      Buffer.byteLength(input, "utf8") +
      Buffer.byteLength(expectedOutput, "utf8");
    return { input, expectedOutput };
  });
  if (totalBytes > 2_097_152)
    throw new LabValidationError("Combined test data exceeds 2 MiB.");

  const limits = Object.hasOwn(body, "limits")
    ? object(body.limits, ["cpuTimeSeconds", "memoryLimitMb"], [])
    : {};
  return {
    title,
    statement,
    opensAt,
    deadline,
    maxScore,
    constraints,
    tests,
    limits: {
      cpuTimeSeconds: Object.hasOwn(limits, "cpuTimeSeconds")
        ? integer(limits.cpuTimeSeconds, 1, 5)
        : 1,
      memoryLimitMb: Object.hasOwn(limits, "memoryLimitMb")
        ? integer(limits.memoryLimitMb, 64, 512)
        : 256,
    },
  };
}

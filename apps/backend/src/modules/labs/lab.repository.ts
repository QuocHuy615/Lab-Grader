import type { Pool } from "pg";
import type { CreateLabInput, CreatedLab, LabStore } from "./lab.types.js";
import { withTransaction } from "../../db/pool.js";

export class LabCreationError extends Error {
  constructor(public readonly code: "class-not-found" | "forbidden") {
    super(
      code === "class-not-found"
        ? "Class not found."
        : "Only an assigned TA may create a lab in this class.",
    );
    this.name = "LabCreationError";
  }
}

interface LabRow {
  lab_id: string;
  class_id: string;
  title: string;
  statement: string;
  opens_at: Date;
  deadline: Date;
  max_score_units: number;
  cpu_time_seconds: number;
  memory_limit_mb: number;
  created_at: Date;
}

function scoreUnits(score: number): number {
  const units = Math.round(score * 100);
  if (
    !Number.isFinite(score) ||
    score < 1 ||
    score > 100 ||
    units / 100 !== score
  )
    throw new RangeError("maxScore must be from 1 to 100 in hundredths.");
  return units;
}

function deductionUnits(deduction: number): number {
  const units = Math.round(deduction * 100);
  if (
    !Number.isFinite(deduction) ||
    deduction < 0 ||
    deduction > 10 ||
    units / 100 !== deduction
  )
    throw new RangeError("Deduction must be from 0 to 10 in hundredths.");
  return units;
}

export function createPostgresLabStore(pool: Pool): LabStore {
  return {
    async assertCanCreate(classId, actorId) {
      // The class lookup intentionally precedes the ownership check (404 vs 403).
      const classroom = await pool.query(
        `SELECT class_id
         FROM leetkob.classes
         WHERE class_id = $1`,
        [classId],
      );
      if (classroom.rowCount === 0)
        throw new LabCreationError("class-not-found");
      const access = await pool.query(
        `SELECT 1
         FROM leetkob.users u
           JOIN leetkob.class_memberships m USING (user_id)
         WHERE m.class_id = $1
           AND u.user_id = $2
           AND u.role = 'ta'`,
        [classId, actorId],
      );
      if (access.rowCount === 0) throw new LabCreationError("forbidden");
    },
    create: (input, clock) => createLab(pool, input, clock),
  };
}

export async function createLab(
  pool: Pool,
  input: CreateLabInput,
  clock: () => Date = () => new Date(),
): Promise<CreatedLab> {
  return withTransaction(pool, async (client) => {
    // All authorization reads and inserts use this single transaction/client.
    // Lock in class -> user -> membership order. Keep these locks until COMMIT.
    const classroom = await client.query(
      `SELECT class_id
       FROM leetkob.classes
       WHERE class_id = $1
       FOR KEY SHARE`,
      [input.classId],
    );
    if (classroom.rowCount === 0) throw new LabCreationError("class-not-found");

    // FOR SHARE, not KEY SHARE: role is a non-key column and must not change.
    const actor = await client.query<{ role: string }>(
      `SELECT role
       FROM leetkob.users
       WHERE user_id = $1
       FOR SHARE`,
      [input.actorId],
    );
    if (actor.rows[0]?.role !== "ta") throw new LabCreationError("forbidden");

    const membership = await client.query(
      `SELECT user_id
       FROM leetkob.class_memberships
       WHERE class_id = $1
         AND user_id = $2
       FOR SHARE`,
      [input.classId, input.actorId],
    );
    if (membership.rowCount === 0) throw new LabCreationError("forbidden");

    const maxScoreUnits = scoreUnits(input.maxScore ?? 10);
    const {
      rows: [lab],
    } = await client.query<LabRow>(
      `INSERT INTO leetkob.labs
         (class_id, created_by, title, statement, opens_at, deadline,
          max_score_units, cpu_time_seconds, memory_limit_mb, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING lab_id, class_id, title, statement, opens_at, deadline,
                 max_score_units, cpu_time_seconds, memory_limit_mb, created_at`,
      [
        input.classId,
        input.actorId,
        input.title.trim(),
        input.statement,
        input.opensAt,
        input.deadline,
        maxScoreUnits,
        input.limits.cpuTimeSeconds,
        input.limits.memoryLimitMb,
        clock(),
      ],
    );

    const constraints: CreatedLab["constraints"] = [];
    for (const [index, constraint] of input.constraints.entries()) {
      const constraintId = `C${index + 1}`;
      const units = deductionUnits(constraint.deduction);
      const text = constraint.text.trim();
      await client.query(
        `INSERT INTO leetkob.constraints
           (lab_id, constraint_id, position, text, deduction_units)
         VALUES ($1, $2, $3, $4, $5)`,
        [lab.lab_id, constraintId, index + 1, text, units],
      );
      constraints.push({ constraintId, text, deduction: units / 100 });
    }

    for (const [index, testCase] of input.tests.entries()) {
      await client.query(
        `INSERT INTO leetkob.test_cases (lab_id, position, input, expected_output)
         VALUES ($1, $2, $3, $4)`,
        [lab.lab_id, index + 1, testCase.input, testCase.expectedOutput],
      );
    }

    // withTransaction commits before this value reaches the caller. Raw private
    // tests and the actor's identity are deliberately absent from the result.
    return {
      labId: lab.lab_id,
      classId: lab.class_id,
      title: lab.title,
      statement: lab.statement,
      opensAt: lab.opens_at.toISOString(),
      deadline: lab.deadline.toISOString(),
      maxScore: lab.max_score_units / 100,
      constraints,
      testCount: input.tests.length,
      limits: {
        cpuTimeSeconds: lab.cpu_time_seconds,
        memoryLimitMb: lab.memory_limit_mb,
      },
      createdAt: lab.created_at.toISOString(),
    };
  });
}

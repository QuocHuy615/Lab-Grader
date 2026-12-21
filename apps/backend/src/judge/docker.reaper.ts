import type { DockerCli } from "./docker.cli.js";

function validExpiry(expires: unknown): expires is string {
  return (
    typeof expires === "string" &&
    /^[0-9]{1,16}$/.test(expires) &&
    Number.isSafeInteger(Number(expires))
  );
}

export async function reapExpiredContainers(
  cli: DockerCli,
  scope: string,
  now = Date.now(),
): Promise<number> {
  if (!/^[a-f0-9]{64}$/.test(scope) || !Number.isSafeInteger(now) || now < 0)
    throw new RangeError("Invalid sandbox reaper scope/time.");
  const options = { timeoutMs: 10000, outputLimitBytes: 65536 };
  const listed = await cli(
    [
      "container",
      "ls",
      "--all",
      "--no-trunc",
      "--filter",
      `label=leetkob.sandbox.scope=${scope}`,
      "--filter",
      "label=leetkob.sandbox.owner",
      "--format",
      '{"id":{{json .ID}},"expires":{{json (.Label "leetkob.sandbox.expires")}}}',
    ],
    options,
  );
  if (listed.exitCode !== 0) throw new Error("Sandbox orphan listing failed.");
  const rows = listed.stdout.toString().trim().split("\n").filter(Boolean);
  if (rows.length > 100) throw new Error("Invalid sandbox orphan metadata.");
  const containers = rows.map((row) => {
    let data: { id: unknown; expires?: unknown } | null;
    try {
      data = JSON.parse(row);
    } catch {
      throw new Error("Invalid sandbox orphan metadata.");
    }
    if (typeof data?.id !== "string" || !/^[a-f0-9]{64}$/.test(data.id))
      throw new Error("Invalid sandbox orphan metadata.");
    return { id: data.id, expires: data.expires };
  });
  let removed = 0;
  for (const { id, expires } of containers) {
    // Only a clearly unexpired listing can skip the checks before removal.
    if (validExpiry(expires) && Number(expires) > now) continue;
    const inspected = await cli(
      [
        "container",
        "inspect",
        "--format",
        '{"name":{{json .Name}},' +
          '"owner":{{json (index .Config.Labels "leetkob.sandbox.owner")}},' +
          '"scope":{{json (index .Config.Labels "leetkob.sandbox.scope")}},' +
          '"expires":{{json (index .Config.Labels "leetkob.sandbox.expires")}}}',
        id,
      ],
      options,
    );
    if (inspected.exitCode !== 0) {
      const gone = await cli(
        [
          "container",
          "ls",
          "--all",
          "--no-trunc",
          "--filter",
          `id=${id}`,
          "--format",
          "{{.ID}}",
        ],
        options,
      );
      if (gone.exitCode === 0 && !gone.stdout.length) continue;
      throw new Error("Sandbox orphan inspection failed.");
    }
    let data;
    try {
      data = JSON.parse(inspected.stdout.toString());
    } catch {
      throw new Error("Invalid sandbox orphan metadata.");
    }
    if (
      data.scope !== scope ||
      !/^\/leetkob-sandbox-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
        data.name,
      ) ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
        data.owner,
      )
    )
      continue;
    if (!validExpiry(data.expires))
      throw new Error("Invalid sandbox orphan expiry.");
    if (Number(data.expires) > now) continue;
    await cli(["container", "rm", "--force", id], options);
    const remaining = await cli(
      [
        "container",
        "ls",
        "--all",
        "--no-trunc",
        "--filter",
        `id=${id}`,
        "--format",
        "{{.ID}}",
      ],
      options,
    );
    if (remaining.exitCode !== 0 || remaining.stdout.toString().trim())
      throw new Error("Sandbox orphan removal failed.");
    removed++;
  }
  return removed;
}

import { randomUUID } from "node:crypto";
import {
  measureSubmissionStep,
  type SubmissionTelemetry,
} from "../observability/submission-telemetry.js";
import {
  createDockerCli,
  DockerCommandError,
  type DockerCli,
  type DockerCommandResult,
} from "./docker.cli.js";
import { createSandboxPolicy } from "./sandbox.policy.js";
import type { SandboxPolicy } from "./sandbox.types.js";

class DockerContainerError extends Error {
  constructor(code: string) {
    super(`Sandbox container operation failed (${code}).`);
  }
}
const namePattern =
  /^leetkob-sandbox-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const idPattern = /^[a-f0-9]{64}$/;
const metadataOptions = { timeoutMs: 10000, outputLimitBytes: 65536 };
function ensure(result: DockerCommandResult, code: string) {
  if (result.exitCode !== 0) throw new DockerContainerError(code);
  return result.stdout.toString("utf8").trim();
}

function checkPolicy(policy: SandboxPolicy) {
  if (!namePattern.test(policy.name))
    throw new RangeError("Invalid sandbox container policy name.");
  const canonical = createSandboxPolicy(policy.imageId, policy.stage, {
    cpuTimeSeconds: policy.stage === "compile" ? 1 : policy.cpuTimeSeconds,
    memoryLimitMb: policy.stage === "compile" ? 64 : policy.memoryLimitMb,
  });
  const expected = canonical.createArgs.map((arg) =>
    arg === canonical.name ? policy.name : arg,
  );
  if (
    policy.cpuTimeSeconds !== canonical.cpuTimeSeconds ||
    policy.memoryLimitMb !== canonical.memoryLimitMb ||
    policy.wallTimeMs !== canonical.wallTimeMs ||
    policy.outputLimitBytes !== canonical.outputLimitBytes ||
    JSON.stringify(policy.createArgs) !== JSON.stringify(expected)
  )
    throw new RangeError("Invalid sandbox container policy.");
}

interface OwnedContainer {
  owner: string;
  pending: Promise<void>;
  id?: string;
  removing?: Promise<void>;
}

export interface ContainerScope {
  scope: string;
  now?: () => number;
}

export function createDockerContainers(
  cli: DockerCli = createDockerCli(),
  scope?: ContainerScope,
  telemetry?: SubmissionTelemetry,
) {
  if (scope && !/^[a-f0-9]{64}$/.test(scope.scope))
    throw new RangeError("Invalid sandbox scope.");
  const owned = new Map<string, OwnedContainer>();
  async function locate(filter: string) {
    const text = ensure(
      await cli(
        [
          "container",
          "ls",
          "--all",
          "--no-trunc",
          "--filter",
          filter,
          "--format",
          "{{.ID}}",
        ],
        metadataOptions,
      ),
      "inspect-failed",
    );
    if (!text) return undefined;
    if (!idPattern.test(text))
      throw new DockerContainerError("invalid-metadata");
    return text;
  }
  async function remove(name: string): Promise<void> {
    if (!namePattern.test(name))
      throw new RangeError("Invalid sandbox container name.");
    const record = owned.get(name);
    if (!record) return;
    if (record.removing) return record.removing;
    const removing = measureSubmissionStep(
      telemetry,
      "sandbox.cleanup",
      async () => {
        // Even after user cancellation, wait for bounded create/start acknowledgement
        // before deleting. Killing a CLI alone does not undo a daemon-side operation.
        await record.pending.catch(() => {});
        const id = record.id ?? (await locate(`name=^/${name}$`));
        if (!id) throw new DockerContainerError("creation-uncertain");
        const inspected = await cli(
          [
            "container",
            "inspect",
            "--format",
            '{{json (index .Config.Labels "leetkob.sandbox.owner")}}',
            id,
          ],
          metadataOptions,
        );
        // A failed inspect alone does not prove that a known container is gone.
        if (
          record.id &&
          inspected.exitCode !== 0 &&
          !(await locate(`id=${id}`))
        ) {
          owned.delete(name);
          return;
        }
        const ownerText = ensure(inspected, "inspect-failed");
        let owner: unknown;
        try {
          owner = JSON.parse(ownerText);
        } catch {
          throw new DockerContainerError("invalid-metadata");
        }
        // A name collision is not permission to remove the pre-existing container.
        if (owner !== record.owner) {
          owned.delete(name);
          return;
        }
        await cli(["container", "rm", "--force", id], metadataOptions);
        if (await locate(`id=${id}`))
          throw new DockerContainerError("remove-failed");
        owned.delete(name);
      },
    );
    record.removing = removing;
    try {
      await removing;
    } finally {
      record.removing = undefined;
    }
  }
  return {
    async resolveImage(reference: string) {
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_./:@-]{0,254}$/.test(reference))
        throw new RangeError("Invalid sandbox image reference.");
      const id = ensure(
        await cli(
          ["image", "inspect", "--format", "{{.Id}}", reference],
          metadataOptions,
        ),
        "image-unavailable",
      );
      if (!/^sha256:[a-f0-9]{64}$/.test(id))
        throw new DockerContainerError("invalid-image-id");
      return id;
    },

    async create(policy: SandboxPolicy, signal: AbortSignal) {
      checkPolicy(policy);
      if (signal.aborted) throw new DockerCommandError("aborted");
      if (owned.has(policy.name))
        throw new DockerContainerError("name-already-owned");
      const record: OwnedContainer = {
        owner: randomUUID(),
        pending: Promise.resolve(),
      };
      owned.set(policy.name, record);
      const args = [
        ...policy.createArgs.slice(0, -3),
        "--label",
        `leetkob.sandbox.owner=${record.owner}`,
        ...(scope
          ? [
              "--label",
              `leetkob.sandbox.scope=${scope.scope}`,
              "--label",
              `leetkob.sandbox.expires=${(scope.now ?? Date.now)() + 120_000}`,
              "--label",
              `leetkob.sandbox.stage=${policy.stage}`,
            ]
          : []),
        ...policy.createArgs.slice(-3),
      ];
      const pending = (async () => {
        const id = await measureSubmissionStep(
          telemetry,
          "sandbox.create",
          async () => {
            const id = ensure(
              await cli(args, metadataOptions),
              "create-failed",
            );
            if (!idPattern.test(id))
              throw new DockerContainerError("invalid-container-id");
            return id;
          },
        );
        record.id = id;
        if (signal.aborted) throw new DockerCommandError("aborted");
        await measureSubmissionStep(telemetry, "sandbox.start", async () =>
          ensure(await cli(["start", id], metadataOptions), "start-failed"),
        );
        if (signal.aborted) throw new DockerCommandError("aborted");
      })();
      record.pending = pending;
      try {
        await pending;
      } catch (error) {
        await remove(policy.name);
        throw error;
      }
    },
    remove,
  };
}

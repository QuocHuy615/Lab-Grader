import type { SubmissionReceipt } from "./types";

export function watchSubmission(options: {
  initial: SubmissionReceipt;
  intervalMs?: number;
  load: (id: string, signal: AbortSignal) => Promise<SubmissionReceipt>;
  onUpdate: (receipt: SubmissionReceipt) => void;
  onError: (error: unknown) => void;
}) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const pending = (receipt: SubmissionReceipt) =>
    receipt.status === "queued" || receipt.status === "running";
  const interval = options.intervalMs ?? 2000;
  if (!Number.isInteger(interval) || interval < 1)
    throw new RangeError("Invalid polling interval.");
  function schedule() {
    if (!controller.signal.aborted)
      timer = setTimeout(() => {
        void tick();
      }, interval);
  }
  async function tick() {
    try {
      const receipt = await options.load(
        options.initial.submissionId,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (receipt.submissionId !== options.initial.submissionId)
        throw new Error("Unexpected submission response.");
      options.onUpdate(receipt);
      if (pending(receipt)) schedule();
    } catch (error) {
      if (!controller.signal.aborted) options.onError(error);
    }
  }
  if (pending(options.initial)) schedule();
  return () => {
    controller.abort();
    if (timer !== undefined) clearTimeout(timer);
  };
}

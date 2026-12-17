import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { ApiError } from "@/services";
import { sendAppeal } from "@/services/apis/appeals";
import type { AppealReceipt } from "./types";

export function StudentAppealForm({
  submissionId,
  constraintId,
  onSubmitted,
  onConflict,
}: {
  submissionId: string;
  constraintId: string;
  onSubmitted: (appeal: AppealReceipt) => void;
  onConflict: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [explanation, setExplanation] = useState("");
  const length = Array.from(explanation.trim()).length;
  const submission = useMutation({
    mutationFn: () =>
      sendAppeal(submissionId, constraintId, explanation.trim()),
    onSuccess: onSubmitted,
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) onConflict();
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (length < 1 || length > 1000 || submission.isPending) return;
    submission.mutate();
  }

  if (!open)
    return (
      <button
        className="font-semibold text-emerald-800 underline"
        type="button"
        onClick={() => setOpen(true)}
      >
        Khiếu nại {constraintId}
      </button>
    );

  return (
    <form onSubmit={submit} className="space-y-2">
      <label className="block text-slate-700">
        Giải thích vì sao bạn không vi phạm {constraintId}
        <textarea
          className="block w-full rounded-md border border-slate-300 bg-white p-2 text-slate-900"
          rows={3}
          value={explanation}
          onChange={(event) => setExplanation(event.target.value)}
          disabled={submission.isPending}
          required
        />
      </label>
      <p className="m-0 text-slate-600">{length}/1000 ký tự</p>
      {submission.isError && (
        <p role="alert" className="m-0 text-rose-800">
          {submission.error instanceof ApiError &&
          submission.error.status === 409
            ? "Bạn đã gửi khiếu nại cho khoản trừ này hoặc đã hết hạn khiếu nại."
            : "Không gửi được khiếu nại. Hãy thử lại sau."}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={submission.isPending || length < 1 || length > 1000}
        >
          {submission.isPending ? "Đang gửi…" : "Gửi khiếu nại"}
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={submission.isPending}
          onClick={() => setOpen(false)}
        >
          Hủy
        </button>
      </div>
    </form>
  );
}

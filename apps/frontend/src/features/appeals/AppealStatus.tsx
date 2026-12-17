import type { AppealRecord } from "./types";

const labels = {
  pending: "Đang chờ",
  accepted: "Đã chấp nhận",
  rejected: "Đã bác",
};

export function AppealStatus({ appeal }: { appeal: AppealRecord }) {
  return (
    <div className="space-y-1 text-sm">
      <p className="font-semibold m-0">
        {appeal.constraintId} · {labels[appeal.status]}
      </p>
      <p className="whitespace-pre-wrap break-words m-0">
        {appeal.explanation}
      </p>
      {appeal.decision && (
        <div className="space-y-1">
          <p className="whitespace-pre-wrap break-words m-0">
            Lý do của TA: {appeal.decision.reason}
          </p>
          <p className="m-0">
            Điểm: {appeal.decision.previousScore} → {appeal.decision.finalScore}
            {" · "}
            {new Date(appeal.decision.decidedAt).toLocaleString("vi-VN")}
          </p>
        </div>
      )}
    </div>
  );
}

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { API_ROUTE } from "@/constants";
import { getAppealHistory } from "@/services/apis/appeals";
import { AppealStatus } from "../appeals/AppealStatus";
import { StudentAppealForm } from "../appeals/StudentAppealForm";
import type { AppealRecord } from "../appeals/types";
import type { PublishedGradeView, SubmissionReceipt } from "./types";
import "./results.css";
const labels = {
  AC: "Chấp nhận",
  WA: "Sai kết quả",
  TLE: "Quá thời gian",
  MLE: "Quá bộ nhớ",
  RE: "Lỗi chạy",
  CE: "Lỗi biên dịch",
};
export function SubmissionResult({
  result,
}: {
  result: NonNullable<SubmissionReceipt["result"]>;
}) {
  const passed = result.tests.filter((test) => test.verdict === "AC").length;
  return (
    <section className="submission-result" aria-label="Kết quả chấm test">
      <h3>Kết quả chấm test</h3>
      <strong className={`judge-verdict verdict-${result.verdict}`}>
        {result.verdict} · {labels[result.verdict]}
      </strong>
      {result.verdict === "CE" ? (
        <p>Biên dịch không thành công. Chưa chạy test.</p>
      ) : (
        <>
          <p>
            {passed}/{result.tests.length} test đạt.
          </p>
          <div className="submission-test-table">
            <table>
              <caption>Verdict từng test</caption>
              <thead>
                <tr>
                  <th scope="col">Test</th>
                  <th scope="col">Verdict</th>
                </tr>
              </thead>
              <tbody>
                {result.tests.map((test) => (
                  <tr key={test.position}>
                    <th scope="row">Test {test.position}</th>
                    <td>
                      <span className={`judge-verdict verdict-${test.verdict}`}>
                        {test.verdict} · {labels[test.verdict]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="submission-result-note">
        Đây là kết quả chạy test, chưa phải điểm cuối. Kết quả soát ràng buộc
        được TA duyệt riêng trước khi công bố.
      </p>
    </section>
  );
}

export function PublishedGradeCard({
  grade,
  submissionId,
  token,
}: {
  grade: PublishedGradeView;
  submissionId: string;
  token: string;
}) {
  const client = useQueryClient();
  const historyKey = [API_ROUTE.APPEALS.HISTORY.API_KEY, submissionId, token];
  const history = useQuery({
    queryKey: historyKey,
    queryFn: ({ signal }) => getAppealHistory(submissionId, signal),
    refetchInterval: (query) =>
      query.state.data?.items.some((appeal) => appeal.status === "pending")
        ? 5000
        : false,
  });
  const appeals = history.data?.items ?? [];
  const accepted = appeals
    .filter((appeal) => appeal.status === "accepted")
    .map((appeal) => appeal.appealId)
    .join(",");
  const appealOpen =
    Date.now() < Date.parse(grade.publishedAt) + 7 * 24 * 60 * 60 * 1000;

  useEffect(() => {
    if (!accepted) return;
    void client.invalidateQueries({
      queryKey: [API_ROUTE.SUBMISSIONS.DETAIL.API_KEY, submissionId, token],
    });
  }, [accepted, client, submissionId, token]);

  return (
    <section
      className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 space-y-3"
      aria-label="Điểm chính thức đã công bố"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 block">
            Điểm chính thức đã công bố
          </span>
          <strong className="text-xl font-bold text-emerald-900">
            {grade.finalScore} / {grade.maxScore} điểm
          </strong>
        </div>
        <span className="text-[11px] text-emerald-800 bg-white px-2.5 py-1 rounded border border-emerald-200">
          Công bố: {new Date(grade.publishedAt).toLocaleString("vi-VN")}
        </span>
      </div>

      <div className="flex flex-wrap gap-4 text-xs text-emerald-900">
        <span>
          Điểm test: <strong>{grade.baseScore}</strong>
        </span>
        <span>
          Trừ vi phạm:{" "}
          <strong className={grade.totalDeduction > 0 ? "text-rose-700" : ""}>
            -{grade.totalDeduction}
          </strong>
        </span>
      </div>

      {grade.violations.length > 0 ? (
        <div className="space-y-2 pt-2 border-t border-emerald-200/80">
          <span className="text-xs font-semibold text-rose-800 block">
            Vi phạm ràng buộc được TA xác nhận:
          </span>
          {grade.violations.map((v) => (
            <div
              key={v.constraintId}
              className="rounded-md bg-white border border-rose-200 p-2.5 text-xs space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-slate-900">
                  {v.constraintId}
                </span>
                <span className="font-semibold text-rose-700">
                  -{v.deduction} điểm
                </span>
              </div>
              <p className="text-slate-700 m-0">{v.constraintText}</p>
              <p className="text-slate-500 m-0">Lý do TA: {v.reason}</p>
              {v.evidence && v.evidence.length > 0 && (
                <div className="text-slate-500 text-[11px] space-y-1">
                  <span>Bằng chứng:</span>
                  <ul className="list-disc list-inside m-0">
                    {v.evidence.map((e, i) => (
                      <li key={i}>
                        Dòng {e.line}: <code>{e.text}</code>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {appealOpen &&
                history.isSuccess &&
                !appeals.some(
                  (appeal) => appeal.constraintId === v.constraintId,
                ) && (
                  <StudentAppealForm
                    submissionId={submissionId}
                    constraintId={v.constraintId}
                    onSubmitted={(appeal) => {
                      client.setQueryData<{ items: AppealRecord[] }>(
                        historyKey,
                        (previous) => {
                          const items = previous?.items ?? [];
                          if (
                            items.some(
                              (item) => item.appealId === appeal.appealId,
                            )
                          )
                            return previous;
                          return {
                            items: [...items, { ...appeal, decision: null }],
                          };
                        },
                      );
                      void history.refetch();
                    }}
                    onConflict={() => void history.refetch()}
                  />
                )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-emerald-800 m-0">
          Không có vi phạm ràng buộc bị trừ điểm.
        </p>
      )}
      {!appealOpen && grade.violations.length > 0 && (
        <p className="text-xs m-0">Đã hết hạn khiếu nại.</p>
      )}
      {history.isError && (
        <p role="alert" className="text-sm m-0">
          Không tải được khiếu nại.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => void history.refetch()}
          >
            Thử lại
          </button>
        </p>
      )}
      {appeals.length > 0 && (
        <div className="space-y-2 border-t border-emerald-200 pt-2">
          <h3 className="text-sm font-semibold m-0">Lịch sử khiếu nại</h3>
          <ul className="grid gap-2 m-0 p-0 list-none">
            {appeals.map((appeal) => (
              <li
                key={appeal.appealId}
                className="rounded-md border border-emerald-200 bg-white p-2 text-slate-800"
              >
                <AppealStatus appeal={appeal} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

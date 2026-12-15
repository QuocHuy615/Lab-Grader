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

export function PublishedGradeCard({ grade }: { grade: PublishedGradeView }) {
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
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-emerald-800 m-0">
          Không có vi phạm ràng buộc bị trừ điểm.
        </p>
      )}
    </section>
  );
}

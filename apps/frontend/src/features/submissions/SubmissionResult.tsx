import type { SubmissionReceipt } from "./types";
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

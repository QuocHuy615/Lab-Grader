import { Link, useParams } from "react-router-dom";
import {
  CatalogGate,
  ReadState,
  useCatalogRead,
  dateTime,
  availabilityLabels,
} from "../../catalog/CatalogUi";
import type { LabDetail } from "../../catalog/types";
export function LabDetailPage() {
  const { labId = "" } = useParams();
  return (
    <CatalogGate>
      {(token, role) => (
        <Detail
          key={`${token}:${labId}`}
          token={token}
          role={role}
          labId={labId}
        />
      )}
    </CatalogGate>
  );
}
function Detail({
  token,
  role,
  labId,
}: {
  token: string;
  role: "ta" | "student";
  labId: string;
}) {
  const state = useCatalogRead<LabDetail>(
      `/labs/${encodeURIComponent(labId)}`,
      token,
    ),
    lab = state.data;
  return (
    <div className="catalog-page">
      <Link to="/labs">← Danh sách bài lab</Link>
      <ReadState {...state} />
      {lab && (
        <>
          <header className="page-header">
            <div className="catalog-toolbar">
              <Link to={`/classes/${encodeURIComponent(lab.classId)}`}>
                {lab.className}
              </Link>
              <span className={`catalog-status ${lab.availability}`}>
                {availabilityLabels[lab.availability]}
              </span>
            </div>
            <h1>{lab.title}</h1>
            <p className="catalog-muted">
              {lab.labId}
              {lab.createdByMe ? " · Bạn đã tạo bài này" : ""}
            </p>
            <p>
              Mở nhận bài: {dateTime(lab.opensAt)}
              <br />
              Hạn nộp: {dateTime(lab.deadline)}
            </p>
          </header>
          <section className="form-card catalog-card">
            <h2>Đề bài</h2>
            <div className="catalog-statement">{lab.statement}</div>
          </section>
          <section className="form-card catalog-card">
            <h2>Ràng buộc và mức trừ</h2>
            {lab.constraints.length ? (
              <ol className="catalog-constraints">
                {lab.constraints.map((c) => (
                  <li key={c.constraintId}>
                    <strong>
                      {c.constraintId} · Trừ {c.deduction}/10 điểm
                    </strong>
                    <br />
                    {c.text}
                  </li>
                ))}
              </ol>
            ) : (
              <p>Bài lab chưa khai báo ràng buộc.</p>
            )}
            <p className="catalog-muted">
              Bài Accepted được soát bằng luật cứng và mô hình. Mô hình nhận đề,
              ràng buộc và code đã bỏ comment, tên, MSSV. TA duyệt trước khi
              công bố điểm.
            </p>
          </section>
          <section className="form-card catalog-card">
            <h2>Thông tin chấm bài</h2>
            <p>
              C++17 · CPU {lab.limits.cpuTimeSeconds} giây · Bộ nhớ{" "}
              {lab.limits.memoryLimitMb} MB · {lab.testCount} test riêng tư
            </p>
            {role === "student" ? (
              lab.availability === "open" ? (
                <Link
                  className="btn btn-primary"
                  to={`/submissions?labId=${encodeURIComponent(lab.labId)}`}
                >
                  Nộp bài này
                </Link>
              ) : (
                <p role="status">Bài lab đã hết hạn nhận bài.</p>
              )
            ) : (
              <div className="catalog-toolbar">
                <Link
                  className="btn btn-primary"
                  to={`/reviews?labId=${encodeURIComponent(lab.labId)}`}
                >
                  Mở hàng chờ duyệt
                </Link>
                <Link
                  to={`/labs/new?classId=${encodeURIComponent(lab.classId)}`}
                >
                  Tạo lab khác trong lớp
                </Link>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

import { Link, useParams } from "react-router-dom";
import {
  CatalogGate,
  MoreButton,
  ReadState,
  useCatalogList,
  useCatalogRead,
} from "../../catalog/CatalogUi";
import type { ClassSummary } from "../../catalog/types";
import { LabList } from "../../labs/pages/LabCatalogPage";
import { ClassStudents } from "../ClassStudents";

export function ClassesPage() {
  return (
    <CatalogGate>
      {(token, role) => <ClassList key={token} token={token} role={role} />}
    </CatalogGate>
  );
}
function ClassList({ token, role }: { token: string; role: "ta" | "student" }) {
  const list = useCatalogList<ClassSummary>("/classes", token);
  return (
    <div className="catalog-page">
      <header className="page-header">
        <span className="eyebrow">KHÔNG GIAN HỌC</span>
        <h1>{role === "ta" ? "Lớp phụ trách" : "Lớp học của tôi"}</h1>
        <p className="page-description">
          {role === "ta"
            ? "Xem thông tin lớp và quản lý bài lab trong các lớp được phân công."
            : "Vào lớp để xem đề thực hành và chọn bài lab cần nộp."}
        </p>
      </header>
      <ReadState {...list} />
      {!list.loading && !list.error && !list.items.length && (
        <p>
          Bạn chưa có lớp học. Hãy liên hệ TA hoặc quản trị viên để được thêm
          vào lớp.
        </p>
      )}
      <div className="catalog-grid">
        {list.items.map((c) => (
          <article className="form-card catalog-card" key={c.classId}>
            <span className="eyebrow">{c.classId}</span>
            <h2>
              <Link to={`/classes/${encodeURIComponent(c.classId)}`}>
                {c.name}
              </Link>
            </h2>
            <p>
              {c.studentCount} sinh viên · {c.taCount} TA · {c.labCount} bài lab
            </p>
            <Link
              className="btn btn-primary"
              to={`/classes/${encodeURIComponent(c.classId)}`}
            >
              Vào lớp
            </Link>
          </article>
        ))}
      </div>
      <MoreButton {...list} />
    </div>
  );
}
export function ClassDetailPage() {
  const { classId = "" } = useParams();
  return (
    <CatalogGate>
      {(token, role) => (
        <ClassDetail
          key={`${token}:${classId}`}
          token={token}
          role={role}
          classId={classId}
        />
      )}
    </CatalogGate>
  );
}
function ClassDetail({
  token,
  role,
  classId,
}: {
  token: string;
  role: "ta" | "student";
  classId: string;
}) {
  const state = useCatalogRead<ClassSummary>(
      `/classes/${encodeURIComponent(classId)}`,
      token,
      true,
    ),
    c = state.data;
  return (
    <div className="catalog-page">
      <Link to="/classes">← Danh sách lớp</Link>
      <ReadState {...state} />
      {c && (
        <>
          <header className="page-header">
            <span className="eyebrow">{c.classId}</span>
            <h1>{c.name}</h1>
            <div className="catalog-metrics">
              <span>{c.studentCount} sinh viên</span>
              <span>{c.taCount} TA phụ trách</span>
              <span>{c.labCount} bài lab</span>
            </div>
          </header>
          {role === "ta" && (
            <ClassStudents
              key={`${token}:${classId}`}
              token={token}
              classId={classId}
              onMembershipChange={state.retry}
            />
          )}
          <LabList
            key={`${token}:${classId}`}
            token={token}
            role={role}
            classId={classId}
          />
        </>
      )}
    </div>
  );
}

import { Link, useSearchParams } from "react-router-dom";
import {
  CatalogGate,
  LabCards,
  MoreButton,
  ReadState,
  useCatalogList,
} from "../../catalog/CatalogUi";
import type { LabSummary } from "../../catalog/types";

export function LabCatalogPage() {
  const [params] = useSearchParams();
  const classId = params.get("classId") ?? undefined;
  return (
    <CatalogGate>
      {(token, role) => (
        <div className="catalog-page">
          <header className="page-header">
            <span className="eyebrow">THỰC HÀNH C++17</span>
            <h1>Bài lab</h1>
            <p className="page-description">
              {role === "ta"
                ? "Các bài lab trong lớp bạn phụ trách. Lọc để xem riêng những bài bạn đã tạo."
                : "Chọn bài lab để đọc đề, xem ràng buộc và nộp bài giải."}
            </p>
          </header>
          {classId && <Link to="/labs">Xem lab của tất cả lớp</Link>}
          <LabList
            key={`${token}:${classId ?? ""}`}
            token={token}
            role={role}
            classId={classId}
          />
        </div>
      )}
    </CatalogGate>
  );
}
export function LabList({
  token,
  role,
  classId,
}: {
  token: string;
  role: "ta" | "student";
  classId?: string;
}) {
  const [params, setParams] = useSearchParams();
  const mine = role === "ta" && params.get("mine") === "1";
  const query = new URLSearchParams();
  if (classId) query.set("classId", classId);
  if (mine) query.set("mine", "1");
  const path = `/labs${query.size ? `?${query}` : ""}`;
  return (
    <section className="catalog-page">
      <div className="catalog-toolbar">
        <h2>Bài lab {classId ? "của lớp" : "của bạn"}</h2>
        {role === "ta" && (
          <>
            <label className="catalog-filter">
              <input
                type="checkbox"
                checked={mine}
                onChange={(e) => {
                  const next = new URLSearchParams(params);
                  if (e.target.checked) next.set("mine", "1");
                  else next.delete("mine");
                  setParams(next);
                }}
              />
              Chỉ lab tôi tạo
            </label>
            <Link
              className="btn btn-primary"
              to={`/labs/new${classId ? `?classId=${encodeURIComponent(classId)}` : ""}`}
            >
              + Tạo bài lab
            </Link>
          </>
        )}
      </div>
      <LabRows key={`${token}:${path}`} path={path} token={token} />
    </section>
  );
}
function LabRows({ path, token }: { path: string; token: string }) {
  const list = useCatalogList<LabSummary>(path, token);
  return (
    <>
      <ReadState {...list} />
      {!list.loading && !list.error && !list.items.length && (
        <p>
          Chưa có bài lab phù hợp. Sinh viên sẽ thấy bài khi đến giờ mở nhận
          bài.
        </p>
      )}
      <LabCards items={list.items} />
      <MoreButton {...list} />
    </>
  );
}

import { Link, useParams } from "react-router-dom";
import {
  Users,
  ShieldCheck,
  BookOpen,
  ArrowRight,
  ArrowLeft,
  School,
} from "lucide-react";
import {
  apiErrorMessage,
  CatalogGate,
  MoreButton,
  ReadState,
} from "../../catalog/CatalogUi";
import { useInfiniteClasses, useQueryClassDetail } from "../../../hooks";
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
  const query = useInfiniteClasses(token);
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const lastPage = query.data?.pages[query.data.pages.length - 1];
  const next = lastPage?.nextCursor ?? null;
  const loading = query.isLoading || query.isFetchingNextPage;
  const error = query.isError ? apiErrorMessage(query.error) : "";
  return (
    <div className="space-y-6">
      <header className="page-header mb-1">
        <span className="eyebrow">KHÔNG GIAN HỌC</span>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          {role === "ta" ? "Lớp phụ trách" : "Lớp học của tôi"}
        </h1>
        <p className="text-slate-600 text-sm mt-1">
          {role === "ta"
            ? "Xem thông tin lớp và quản lý bài lab trong các lớp được phân công."
            : "Vào lớp để xem đề thực hành và chọn bài lab cần nộp."}
        </p>
      </header>

      <ReadState
        loading={loading}
        error={error}
        retry={() => void query.refetch()}
      />

      {!loading && !error && !items.length && (
        <div className="bg-white rounded-lg border border-slate-200 p-12 text-center text-slate-500 shadow-xs">
          <School className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-800 mb-1">
            Chưa có lớp học
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto m-0">
            Bạn chưa có lớp học nào. Hãy liên hệ Trợ giảng hoặc Quản trị viên để
            được thêm vào lớp.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {items.map((c) => (
          <article
            key={c.classId}
            className={
              "bg-white rounded-lg border border-slate-200/90 shadow-xs hover:shadow-md " +
              "hover:border-slate-300 transition-all duration-200 flex flex-col " +
              "justify-between p-6 group hover:-translate-y-0.5"
            }
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span
                  className={
                    "inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold " +
                    "bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap"
                  }
                >
                  <School className="w-3.5 h-3.5" />
                  Lớp học phần
                </span>
                <span className="font-mono text-[11px] text-slate-400 font-medium">
                  {c.classId}
                </span>
              </div>

              <h2
                className={
                  "text-base font-bold text-slate-900 group-hover:text-emerald-700 " +
                  "transition-colors line-clamp-2 leading-snug m-0"
                }
              >
                <Link to={`/classes/${encodeURIComponent(c.classId)}`}>
                  {c.name}
                </Link>
              </h2>

              <div
                className={
                  "bg-slate-50/80 rounded-md p-3 border border-slate-100 grid grid-cols-3 " +
                  "gap-2 text-center text-xs mt-4 mb-5"
                }
              >
                <div className="flex flex-col items-center">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Users className="w-3 h-3 text-slate-400" /> Sinh viên
                  </span>
                  <span className="font-bold text-slate-800 text-sm mt-0.5">
                    {c.studentCount}
                  </span>
                </div>
                <div className="flex flex-col items-center border-x border-slate-200/60">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" /> Trợ
                    giảng
                  </span>
                  <span className="font-bold text-slate-800 text-sm mt-0.5">
                    {c.taCount}
                  </span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <BookOpen className="w-3 h-3 text-slate-400" /> Bài lab
                  </span>
                  <span className="font-bold text-slate-800 text-sm mt-0.5">
                    {c.labCount}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <Link
                className={
                  "w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 " +
                  "rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 " +
                  "!bg-emerald-600 hover:!bg-emerald-700 !text-white text-white shadow-xs " +
                  "transition-all cursor-pointer"
                }
                style={{ color: "#ffffff" }}
                to={`/classes/${encodeURIComponent(c.classId)}`}
              >
                <span style={{ color: "#ffffff" }}>Vào lớp học</span>
                <ArrowRight
                  className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                  style={{ color: "#ffffff" }}
                />
              </Link>
            </div>
          </article>
        ))}
      </div>
      <MoreButton
        next={next}
        loading={loading}
        error={error}
        loadMore={() => void query.fetchNextPage()}
      />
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
  const detailQuery = useQueryClassDetail(classId, token);
  const c = detailQuery.data ?? null;
  const error = detailQuery.isError ? apiErrorMessage(detailQuery.error) : "";
  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/classes"
          className={
            "inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 " +
            "hover:text-emerald-700 bg-white border border-slate-200 px-3 py-1.5 " +
            "rounded-md shadow-xs transition-colors"
          }
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Danh sách lớp học</span>
        </Link>
      </div>

      <ReadState
        loading={detailQuery.isLoading}
        error={error}
        retry={() => void detailQuery.refetch()}
      />

      {c && (
        <>
          <header className="page-header bg-white p-6 rounded-lg border border-slate-200 shadow-xs mb-2">
            <div className="flex items-center gap-2 mb-2">
              <span
                className={
                  "font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600 " +
                  "font-semibold border border-slate-200"
                }
              >
                {c.classId}
              </span>
              <span
                className={
                  "inline-flex items-center gap-1 text-xs font-medium text-emerald-700 " +
                  "bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200"
                }
              >
                <School className="w-3 h-3" />
                Lớp học phần
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight m-0">
              {c.name}
            </h1>
            <div
              className={
                "flex flex-wrap items-center gap-4 text-xs text-slate-600 mt-4 " +
                "pt-4 border-t border-slate-100"
              }
            >
              <span className="flex items-center gap-1.5 font-medium">
                <Users className="w-4 h-4 text-slate-400" />
                <strong>{c.studentCount}</strong> sinh viên
              </span>
              <span className="text-slate-300">•</span>
              <span className="flex items-center gap-1.5 font-medium">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <strong>{c.taCount}</strong> trợ giảng phụ trách
              </span>
              <span className="text-slate-300">•</span>
              <span className="flex items-center gap-1.5 font-medium">
                <BookOpen className="w-4 h-4 text-slate-400" />
                <strong>{c.labCount}</strong> bài lab
              </span>
            </div>
          </header>

          {role === "ta" && (
            <ClassStudents
              key={`${token}:${classId}`}
              token={token}
              classId={classId}
              onMembershipChange={() => void detailQuery.refetch()}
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

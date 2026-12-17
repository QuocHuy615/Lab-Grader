import { Link, useSearchParams } from "react-router-dom";
import { Plus, ArrowLeft } from "lucide-react";
import {
  apiErrorMessage,
  CatalogGate,
  LabCards,
  MoreButton,
  ReadState,
} from "../../catalog/CatalogUi";
import { useInfiniteLabs } from "../../../hooks";

export function LabCatalogPage() {
  const [params] = useSearchParams();
  const classId = params.get("classId") ?? undefined;
  return (
    <CatalogGate>
      {(token, role) => (
        <div className="space-y-6">
          <header className="page-header mb-1">
            <span className="eyebrow">THỰC HÀNH C++17</span>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Bài lab
            </h1>
            <p className="text-slate-600 text-sm mt-1">
              {role === "ta"
                ? "Các bài lab trong lớp bạn phụ trách. Lọc để xem riêng những bài bạn đã tạo."
                : "Chọn bài lab để đọc đề, xem ràng buộc và nộp bài giải."}
            </p>
          </header>
          {classId && (
            <div>
              <Link
                to="/labs"
                className={
                  "inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 " +
                  "hover:text-emerald-700 bg-white border border-slate-200 px-3 py-1.5 " +
                  "rounded-md shadow-xs transition-colors"
                }
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Xem lab của tất cả lớp</span>
              </Link>
            </div>
          )}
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
  const [params] = useSearchParams();
  const mine = role === "ta" && params.get("mine") === "1";
  return (
    <section className="space-y-5">
      <div
        className={
          "flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white " +
          "p-5 rounded-lg border border-slate-200 shadow-xs"
        }
      >
        <div>
          <h2 className="text-lg font-bold text-slate-900 m-0">
            Bài lab {classId ? "của lớp" : "của bạn"}
          </h2>
          <p className="text-xs text-slate-500 mt-1 mb-0">
            {role === "ta"
              ? "Quản lý đề bài và thời hạn bài nộp dành cho sinh viên"
              : "Danh sách bài thực hành trong các lớp học phần của bạn"}
          </p>
        </div>
        {role === "ta" && (
          <Link
            className={
              "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-emerald-600 " +
              "hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs " +
              "transition-colors shrink-0"
            }
            to={`/labs/new${classId ? `?classId=${encodeURIComponent(classId)}` : ""}`}
          >
            <Plus className="w-4 h-4" />
            <span>Tạo bài lab</span>
          </Link>
        )}
      </div>
      <LabRows
        key={`${token}:${classId ?? ""}:${mine ? "1" : "0"}`}
        classId={classId}
        mine={mine}
        token={token}
      />
    </section>
  );
}

function LabRows({
  classId,
  mine,
  token,
}: {
  classId?: string;
  mine: boolean;
  token: string;
}) {
  const query = useInfiniteLabs(token, { classId, mine });
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const lastPage = query.data?.pages[query.data.pages.length - 1];
  const next = lastPage?.nextCursor ?? null;
  const loading = query.isLoading || query.isFetchingNextPage;
  const error = query.isError ? apiErrorMessage(query.error) : "";
  return (
    <>
      <ReadState
        loading={loading}
        error={error}
        retry={() => void query.refetch()}
      />
      {!loading && !error && !items.length && (
        <div className="bg-white rounded-lg border border-slate-200 p-12 text-center text-slate-500 shadow-xs">
          <p className="m-0 text-sm">
            Chưa có bài lab phù hợp. Sinh viên sẽ thấy bài khi đến giờ mở nhận
            bài.
          </p>
        </div>
      )}
      <LabCards items={items} />
      <MoreButton
        next={next}
        loading={loading}
        error={error}
        loadMore={() => void query.fetchNextPage()}
      />
    </>
  );
}

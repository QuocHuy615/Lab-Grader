import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  Clock,
  GraduationCap,
  UserCheck,
  FileText,
  AlertTriangle,
  Cpu,
  CheckCircle2,
  Code2,
  ShieldCheck,
  Plus,
} from "lucide-react";
import {
  apiErrorMessage,
  CatalogGate,
  ReadState,
  dateTime,
} from "../../catalog/CatalogUi";
import { useQueryLabDetail } from "../../../hooks";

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
  const detailQuery = useQueryLabDetail(labId, token);
  const lab = detailQuery.data ?? null;
  const error = detailQuery.isError ? apiErrorMessage(detailQuery.error) : "";

  return (
    <div className="space-y-6">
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
          <span>Danh sách bài lab</span>
        </Link>
      </div>

      <ReadState
        loading={detailQuery.isLoading}
        error={error}
        retry={() => void detailQuery.refetch()}
      />

      {lab && (
        <>
          {/* Header Card */}
          <header className="bg-white p-6 rounded-lg border border-slate-200 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <Link
                  to={`/classes/${encodeURIComponent(lab.classId)}`}
                  className={
                    "inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold " +
                    "bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                  }
                >
                  <GraduationCap className="w-3.5 h-3.5 text-slate-500" />
                  <span>{lab.className}</span>
                </Link>

                {lab.availability === "open" ? (
                  <span
                    className={
                      "inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold " +
                      "bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap"
                    }
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
                    Đang nhận bài
                  </span>
                ) : lab.availability === "closed" ? (
                  <span
                    className={
                      "inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium " +
                      "bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap"
                    }
                  >
                    <Clock className="w-3 h-3 text-slate-400" />
                    Đã hết hạn
                  </span>
                ) : (
                  <span
                    className={
                      "inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium " +
                      "bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap"
                    }
                  >
                    <Calendar className="w-3 h-3 text-amber-500" />
                    Chưa mở
                  </span>
                )}

                {lab.createdByMe && (
                  <span
                    className={
                      "inline-flex items-center gap-1 text-xs font-medium text-emerald-700 " +
                      "bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded " +
                      "whitespace-nowrap"
                    }
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Bạn đã tạo bài này
                  </span>
                )}
              </div>

              <span
                className={
                  "font-mono text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 " +
                  "py-0.5 rounded border border-emerald-200"
                }
              >
                {lab.maxScore ?? 10} điểm
              </span>
              {(lab.creatorCode || lab.creatorName || lab.createdBy) && (
                <span
                  className={
                    "font-mono text-xs text-slate-500 bg-slate-50 px-2 py-0.5 " +
                    "rounded border border-slate-200"
                  }
                >
                  GV:{" "}
                  {lab.creatorCode && lab.creatorName
                    ? `${lab.creatorCode} · ${lab.creatorName}`
                    : lab.creatorCode || lab.creatorName || lab.createdBy}
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold text-slate-900 tracking-tight m-0">
              {lab.title}
            </h1>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5 pt-4 border-t border-slate-100">
              <div className="flex items-center gap-2.5 p-3 rounded-md bg-slate-50 border border-slate-100">
                <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                <div className="text-xs">
                  <span className="text-slate-400 block text-[11px]">
                    Thời gian mở nhận bài:
                  </span>
                  <span className="font-semibold text-slate-800">
                    {dateTime(lab.opensAt)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 p-3 rounded-md bg-slate-50 border border-slate-100">
                <Clock
                  className={`w-4 h-4 shrink-0 ${lab.availability === "closed" ? "text-rose-500" : "text-amber-600"}`}
                />
                <div className="text-xs">
                  <span className="text-slate-400 block text-[11px]">
                    Hạn chót nộp bài:
                  </span>
                  <span
                    className={`font-semibold ${lab.availability === "closed" ? "text-rose-600" : "text-slate-800"}`}
                  >
                    {dateTime(lab.deadline)}
                  </span>
                </div>
              </div>
            </div>
          </header>

          {/* Problem Statement Card */}
          <section className="bg-white p-6 rounded-lg border border-slate-200 shadow-xs">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 m-0 mb-3.5">
              <FileText className="w-4 h-4 text-emerald-600" />
              Đề bài thực hành
            </h2>
            <div
              className={
                "bg-slate-50/70 p-4 rounded-lg border border-slate-200/80 text-sm " +
                "text-slate-800 leading-relaxed font-sans whitespace-pre-wrap"
              }
            >
              {lab.statement}
            </div>
          </section>

          {/* Constraints & Deductions Card */}
          <section className="bg-white p-6 rounded-lg border border-slate-200 shadow-xs">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 m-0 mb-3.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Ràng buộc & Quy tắc trừ điểm
            </h2>

            {lab.constraints.length ? (
              <div className="space-y-3">
                {lab.constraints.map((c) => (
                  <div
                    key={c.constraintId}
                    className={
                      "p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 " +
                      "hover:bg-slate-50 transition-colors"
                    }
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span
                        className={
                          "font-mono text-xs font-bold text-slate-900 bg-white px-2 " +
                          "py-0.5 rounded border border-slate-200"
                        }
                      >
                        {c.constraintId}
                      </span>
                      <span
                        className={
                          "inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded " +
                          "bg-rose-50 text-rose-700 border border-rose-200"
                        }
                      >
                        Mức phạt nếu vi phạm: -{c.deduction} điểm
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 m-0 leading-relaxed">
                      {c.text}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 m-0">
                Bài lab này chưa khai báo ràng buộc trừ điểm nào.
              </p>
            )}

            <div
              className={
                "mt-4 p-3 rounded-md bg-emerald-50/60 border border-emerald-100 flex " +
                "items-start gap-2.5 text-xs text-emerald-900"
              }
            >
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong>Cơ chế soát xét:</strong> Bài Accepted được tự động rà
                soát bằng bộ phân tích AST và AI Gemini. Đề xuất trừ điểm luôn
                được Trợ giảng đối chiếu và phê duyệt trước khi công bố.
              </span>
            </div>
          </section>

          {/* Execution Specs & CTAs */}
          <section className="bg-white p-6 rounded-lg border border-slate-200 shadow-xs">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 m-0 mb-3.5">
              <Cpu className="w-4 h-4 text-emerald-600" />
              Thông số môi trường chấm bài
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
              <div className="p-3 rounded-md bg-slate-50 border border-slate-100 text-center">
                <span className="text-[11px] text-slate-400 block">
                  Trình biên dịch
                </span>
                <span className="font-bold text-xs text-slate-800 mt-0.5 block">
                  C++17 (g++12 -O2)
                </span>
              </div>
              <div className="p-3 rounded-md bg-slate-50 border border-slate-100 text-center">
                <span className="text-[11px] text-slate-400 block">
                  Giới hạn CPU
                </span>
                <span className="font-bold text-xs text-slate-800 mt-0.5 block">
                  {lab.limits.cpuTimeSeconds} giây
                </span>
              </div>
              <div className="p-3 rounded-md bg-slate-50 border border-slate-100 text-center">
                <span className="text-[11px] text-slate-400 block">
                  Giới hạn RAM
                </span>
                <span className="font-bold text-xs text-slate-800 mt-0.5 block">
                  {lab.limits.memoryLimitMb} MB
                </span>
              </div>
              <div className="p-3 rounded-md bg-slate-50 border border-slate-100 text-center">
                <span className="text-[11px] text-slate-400 block">
                  Bộ kiểm thử
                </span>
                <span className="font-bold text-xs text-slate-800 mt-0.5 block">
                  {lab.testCount} test cases
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              {role === "student" ? (
                lab.availability === "open" ? (
                  <Link
                    className={
                      "inline-flex items-center gap-2 px-5 py-2.5 rounded-md text-xs " +
                      "font-semibold bg-emerald-600 hover:bg-emerald-700 !bg-emerald-600 " +
                      "hover:!bg-emerald-700 !text-white text-white shadow-xs transition-all " +
                      "cursor-pointer"
                    }
                    style={{ color: "#ffffff" }}
                    to={`/submissions?labId=${encodeURIComponent(lab.labId)}`}
                  >
                    <Code2 className="w-4 h-4" style={{ color: "#ffffff" }} />
                    <span style={{ color: "#ffffff" }}>
                      Nộp bài giải C++ ngay
                    </span>
                  </Link>
                ) : (
                  <div
                    className={
                      "p-2.5 rounded-md bg-slate-100 text-slate-600 text-xs " +
                      "font-medium border border-slate-200"
                    }
                  >
                    Bài lab đã hết hạn nhận bài.
                  </div>
                )
              ) : (
                <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                  <Link
                    className={
                      "inline-flex items-center gap-2 px-5 py-2.5 rounded-md text-xs " +
                      "font-semibold bg-emerald-600 hover:bg-emerald-700 !bg-emerald-600 " +
                      "hover:!bg-emerald-700 !text-white text-white shadow-xs transition-all " +
                      "cursor-pointer"
                    }
                    style={{ color: "#ffffff" }}
                    to={`/reviews/${encodeURIComponent(lab.labId)}`}
                  >
                    <CheckCircle2
                      className="w-4 h-4"
                      style={{ color: "#ffffff" }}
                    />
                    <span style={{ color: "#ffffff" }}>
                      Mở hàng chờ duyệt kết quả
                    </span>
                  </Link>
                  <Link
                    to={`/labs/new?classId=${encodeURIComponent(lab.classId)}`}
                    className={
                      "inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md text-xs " +
                      "font-semibold bg-white hover:bg-slate-50 text-slate-700 border " +
                      "border-slate-200 shadow-xs transition-colors cursor-pointer"
                    }
                  >
                    <Plus className="w-3.5 h-3.5 text-slate-500" />
                    <span>Tạo lab khác trong lớp</span>
                  </Link>
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

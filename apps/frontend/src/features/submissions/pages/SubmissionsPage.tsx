import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type FormEvent,
} from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import CodeMirror from "@uiw/react-codemirror";
import { cpp, cppLanguage } from "@codemirror/lang-cpp";
import { styleTags, tags } from "@lezer/highlight";
import { vscodeDarkInit } from "@uiw/codemirror-theme-vscode";
import {
  ClipboardList,
  Clock,
  Layers,
  List,
  Search,
  X,
  CodeXml,
  FileText,
  Filter,
  Send,
  Upload,
  ChevronLeft,
} from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { selectTheme } from "@/features/theme/themeSlice";
import { useAppSelector } from "@/store/hooks";
import { ApiError } from "../../../services";
import {
  useMutationSubmitCode,
  useQueryLabDetail,
  useInfiniteLabs,
  useInfiniteClasses,
  useQuerySubmission,
} from "../../../hooks";
import type { LabSummary } from "../../catalog/types";
import type { SubmissionReceipt } from "../types";
import { PublishedGradeCard, SubmissionResult } from "../SubmissionResult";
import logoUrl from "@/assets/logo.png";
import { SubmissionHistoryTab } from "./SubmissionHistoryTab";
import "./submission-workspace.css";

interface StoredSubmission {
  submissionId: string;
  labId: string;
  submittedAt: string;
  status: SubmissionReceipt["status"];
  verdict?: string;
}

function getStoredSubmissions(
  userId: string,
): Record<string, StoredSubmission> {
  try {
    return (
      JSON.parse(
        localStorage.getItem(`leetkob_submissions_${userId}`) ?? "{}",
      ) ?? {}
    );
  } catch {
    return {};
  }
}

function saveStoredSubmission(userId: string, receipt: SubmissionReceipt) {
  try {
    const all = getStoredSubmissions(userId);
    all[receipt.labId] = {
      submissionId: receipt.submissionId,
      labId: receipt.labId,
      submittedAt: receipt.submittedAt,
      status: receipt.status,
      verdict: receipt.result?.verdict,
    };
    localStorage.setItem(`leetkob_submissions_${userId}`, JSON.stringify(all));
  } catch {
    // Tracking still works for the current visit.
  }
}

const statuses = {
  queued: "Đang chờ chấm",
  running: "Đang chấm",
  completed: "Đã có kết quả",
  failed: "Chấm bài gặp lỗi",
} satisfies Record<SubmissionReceipt["status"], string>;

const labAvailabilityLabels = {
  open: "Đang nhận bài",
  closed: "Đã hết hạn",
  upcoming: "Chưa mở nhận bài",
} satisfies Record<LabSummary["availability"], string>;
const workspaceTabs = ["statement", "results", "history"] as const;
const labIdPattern = /^lab-[a-z0-9][a-z0-9-]{0,59}$/;
const defaultSplit = 42;
const minSplit = 28;
const maxSplit = 72;
const clampSplit = (value: number) =>
  Math.min(maxSplit, Math.max(minSplit, Math.round(value)));
const maxBytes = 65_536;
const cppExtensions = [cpp()];
const darkCppExtensions = [
  cppLanguage.configure({
    props: [
      styleTags({
        FieldIdentifier: tags.propertyName,
        "CallExpression/FieldExpression/FieldIdentifier FunctionDeclarator/FieldIdentifier":
          tags.function(tags.propertyName),
      }),
    ],
  }),
];
const editorDarkTheme = vscodeDarkInit({
  settings: {
    background: "var(--solve-pane)",
    gutterBackground: "var(--solve-pane)",
    gutterBorder: "#353535",
    lineHighlight: "#2e2e2e",
    fontFamily: 'Consolas, "SFMono-Regular", monospace',
  },
  styles: [
    { tag: tags.standard(tags.typeName), color: "#569cd6" },
    {
      tag: tags.function(tags.definition(tags.variableName)),
      color: "#dcdcaa",
    },
  ],
});
const sampleCode = `#include <iostream>

int main() {
    std::ios::sync_with_stdio(false);
    std::cin.tie(nullptr);

    return 0;
}
`;
const dateTime = (value: string) => new Date(value).toLocaleString("vi-VN");

export function SubmissionsPage() {
  const { session } = useAuth();
  const location = useLocation();

  if (session?.user.role === "student") {
    return (
      <SubmissionForm
        key={session.user.userId}
        userId={session.user.userId}
        token={session.token}
      />
    );
  }

  return (
    <main className="solve-workspace">
      <header className="solve-header">
        <WorkspaceBack to="/labs" />
      </header>
      <section className="solve-guard">
        <h1>Dành cho tài khoản sinh viên</h1>
        <p>Bạn cần tài khoản sinh viên để nộp và xem kết quả bài làm.</p>
        {!session && (
          <Link
            to="/login"
            state={{ returnTo: location.pathname + location.search }}
            className="solve-submit"
          >
            Đăng nhập
          </Link>
        )}
      </section>
    </main>
  );
}

function SubmissionForm({ token, userId }: { token: string; userId: string }) {
  const [params, setParams] = useSearchParams();
  const [split, setSplit] = useState(defaultSplit);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const requestedLab = params.get("labId");
  const labs = useInfiniteLabs(token, undefined, !requestedLab);
  const labId = requestedLab ?? labs.data?.pages[0]?.items[0]?.labId ?? "";

  return (
    <LabWorkspace
      key={labId}
      token={token}
      userId={userId}
      labId={labId}
      loadingLabs={labs.isLoading}
      split={split}
      setSplit={setSplit}
      selectLab={(value) => setParams({ labId: value })}
      source={drafts[labId] ?? ""}
      setSource={(value) =>
        setDrafts((prior) => ({ ...prior, [labId]: value }))
      }
    />
  );
}

function LabWorkspace({
  token,
  userId,
  labId,
  loadingLabs,
  split,
  setSplit,
  selectLab,
  source,
  setSource,
}: {
  token: string;
  userId: string;
  labId: string;
  loadingLabs: boolean;
  split: number;
  setSplit: (value: number) => void;
  selectLab: (value: string) => void;
  source: string;
  setSource: (value: string) => void;
}) {
  const [tab, setTab] = useState<(typeof workspaceTabs)[number]>("statement");
  const theme = useAppSelector(selectTheme);
  const [lastReceipt, setLastReceipt] = useState<SubmissionReceipt | null>(
    () => {
      const stored = getStoredSubmissions(userId)[labId];
      return stored ? { ...stored, language: "cpp17" } : null;
    },
  );
  const [fileBusy, setFileBusy] = useState(false);
  const [error, setError] = useState("");
  const tabList = useRef<HTMLDivElement>(null);

  const validLab = labIdPattern.test(labId);
  const detail = useQueryLabDetail(labId, token, validLab);
  const lab = detail.data;
  const submission = useQuerySubmission(
    lastReceipt?.submissionId ?? null,
    token,
  );
  const submitMutation = useMutationSubmitCode();
  const bytes = new TextEncoder().encode(source).byteLength;
  const validSource =
    source.trim() &&
    bytes <= maxBytes &&
    !/[\uD800-\uDFFF]/u.test(source) &&
    !source.includes("\0");
  const busy = fileBusy || submitMutation.isPending;
  const unavailable =
    submission.error instanceof ApiError &&
    [403, 404].includes(submission.error.status);
  const receipt = unavailable ? null : (submission.data ?? lastReceipt);
  const backPath = lab ? `/labs/${encodeURIComponent(labId)}` : "/labs";

  useEffect(() => {
    if (submission.data) saveStoredSubmission(userId, submission.data);
  }, [submission.data, userId]);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > maxBytes) {
      setError("Dung lượng file vượt quá 64 KiB.");
      return;
    }
    setError("");
    setFileBusy(true);
    try {
      const code = new TextDecoder("utf-8", {
        fatal: true,
        ignoreBOM: true,
      }).decode(await file.arrayBuffer());
      if (code.includes("\0")) throw new Error("NUL");
      setSource(code);
    } catch {
      setError("File phải là mã nguồn UTF-8 hợp lệ và không chứa ký tự NUL.");
    } finally {
      setFileBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !validLab || lab?.availability !== "open" || !validSource)
      return;
    setError("");
    try {
      const result = await submitMutation.mutateAsync({ labId, source });
      saveStoredSubmission(userId, result);
      setLastReceipt(result);
      setTab("results");
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.status === 409
            ? "Bài lab chưa mở nhận bài hoặc đã quá hạn."
            : failure.message
          : "Chưa xác nhận được máy chủ đã nhận bài. Hãy kiểm tra kết nối trước khi thử lại.",
      );
    }
  }

  return (
    <main className="solve-workspace">
      <header className="solve-header">
        <WorkspaceBack to={backPath} />
        <LabPicker
          token={token}
          currentLab={lab}
          selected={labId}
          busy={busy}
          onSelect={selectLab}
        />
        <div className="solve-header-actions">
          <ThemeToggle className="solve-theme-toggle" />
          <button
            className="solve-submit"
            type="submit"
            form="solve-form"
            disabled={busy || !validSource || lab?.availability !== "open"}
          >
            <Send size={16} aria-hidden="true" />
            {submitMutation.isPending ? "Đang nộp…" : "Nộp bài"}
          </button>
        </div>
      </header>

      <div
        className="solve-columns"
        style={{ "--solve-left-width": `${split}%` } as CSSProperties}
      >
        <section
          id="solve-info"
          className="solve-panel"
          aria-label="Bài thực hành và kết quả"
        >
          <div
            className="solve-tabs"
            role="tablist"
            aria-label="Bài thực hành"
            ref={tabList}
            onKeyDown={(event) => {
              if (
                !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
              )
                return;
              event.preventDefault();
              const index = workspaceTabs.indexOf(tab);
              const nextIndex =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? workspaceTabs.length - 1
                    : (index +
                        (event.key === "ArrowRight" ? 1 : -1) +
                        workspaceTabs.length) %
                      workspaceTabs.length;
              const next = workspaceTabs[nextIndex]!;
              setTab(next);
              tabList.current
                ?.querySelector<HTMLButtonElement>(`#solve-tab-${next}`)
                ?.focus();
            }}
          >
            <button
              type="button"
              role="tab"
              id="solve-tab-statement"
              aria-selected={tab === "statement"}
              aria-controls="solve-statement"
              tabIndex={tab === "statement" ? 0 : -1}
              onClick={() => setTab("statement")}
            >
              <FileText size={15} aria-hidden="true" /> Đề bài
            </button>
            <button
              type="button"
              role="tab"
              id="solve-tab-results"
              aria-selected={tab === "results"}
              aria-controls="solve-results"
              tabIndex={tab === "results" ? 0 : -1}
              onClick={() => setTab("results")}
            >
              <ClipboardList size={15} aria-hidden="true" /> Kết quả chấm
            </button>
            <button
              type="button"
              role="tab"
              id="solve-tab-history"
              aria-selected={tab === "history"}
              aria-controls="solve-history"
              tabIndex={tab === "history" ? 0 : -1}
              onClick={() => setTab("history")}
            >
              <Clock size={15} aria-hidden="true" /> Lịch sử nộp bài
            </button>
          </div>

          <div
            id="solve-statement"
            className="solve-panel-content"
            role="tabpanel"
            aria-labelledby="solve-tab-statement"
            tabIndex={0}
            hidden={tab !== "statement"}
          >
            {(loadingLabs || (validLab && detail.isLoading)) && (
              <p role="status">Đang tải đề bài…</p>
            )}
            {detail.isError && (
              <p role="alert">
                Không tải được đề bài.{" "}
                <button
                  type="button"
                  className="solve-link"
                  onClick={() => void detail.refetch()}
                >
                  Thử lại
                </button>
              </p>
            )}
            {!labId && !loadingLabs && (
              <p>Mở danh sách bài lab trên thanh đầu trang để chọn đề.</p>
            )}
            {lab && (
              <article className="solve-statement">
                <h1>{lab.title}</h1>
                <ul className="solve-lab-tags" aria-label="Thông tin bài lab">
                  <li className="solve-lab-tag tag-class">
                    <Layers size={13} aria-hidden="true" />
                    {lab.className}
                  </li>
                  <li className="solve-lab-tag tag-deadline">
                    <Clock size={13} aria-hidden="true" />
                    <span>
                      Hạn nộp{" "}
                      <time dateTime={lab.deadline}>
                        {dateTime(lab.deadline)}
                      </time>
                    </span>
                  </li>
                  <li className={`solve-lab-tag tag-${lab.availability}`}>
                    <span className="solve-tag-dot" aria-hidden="true" />
                    <span role="status">
                      {labAvailabilityLabels[lab.availability]}
                    </span>
                  </li>
                </ul>
                <div className="solve-statement-text">{lab.statement}</div>
                {lab.constraints.length > 0 && (
                  <>
                    <h2>Ràng buộc</h2>
                    <ul className="solve-constraints">
                      {lab.constraints.map((constraint) => (
                        <li key={constraint.constraintId}>
                          <div className="solve-constraint">
                            <span>
                              <code>{constraint.constraintId}</code>{" "}
                              {constraint.text}
                            </span>
                            <span className="solve-deduction">
                              −{constraint.deduction} điểm
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="solve-notice">
                  Mã được soát bằng luật cứng và mô hình sau khi bỏ chú thích và
                  thông tin nhận dạng đã biết. TA duyệt đề xuất trừ điểm trước
                  khi công bố.
                </p>
              </article>
            )}
          </div>

          <div
            id="solve-results"
            className="solve-panel-content"
            role="tabpanel"
            aria-labelledby="solve-tab-results"
            tabIndex={0}
            hidden={tab !== "results"}
          >
            {receipt ? (
              <>
                <div className="solve-receipt" role="status">
                  <strong>{statuses[receipt.status] ?? receipt.status}</strong>
                  <span>Đã nhận lúc {dateTime(receipt.submittedAt)}</span>
                  <code>{receipt.submissionId}</code>
                </div>
                {receipt.result && <SubmissionResult result={receipt.result} />}
                {receipt.publishedGrade && (
                  <PublishedGradeCard
                    key={receipt.submissionId}
                    submissionId={receipt.submissionId}
                    grade={receipt.publishedGrade}
                    token={token}
                  />
                )}
                {(receipt.status === "queued" ||
                  receipt.status === "running") &&
                  !submission.isError && <p>Đang tự động cập nhật kết quả.</p>}
                {receipt.status === "failed" && (
                  <p>Hãy cung cấp mã bài nộp cho TA để kiểm tra.</p>
                )}
              </>
            ) : (
              !submission.isError && (
                <p className="solve-empty">
                  Kết quả sẽ xuất hiện sau khi bạn nộp bài.
                </p>
              )
            )}
            {submission.isError && (
              <p role="alert">
                Không tải được kết quả.{" "}
                <button
                  type="button"
                  className="solve-link"
                  onClick={() => void submission.refetch()}
                >
                  Tra cứu lại
                </button>
              </p>
            )}
          </div>
          <div
            id="solve-history"
            className="solve-panel-content"
            role="tabpanel"
            aria-labelledby="solve-tab-history"
            tabIndex={0}
            hidden={tab !== "history"}
          >
            <SubmissionHistoryTab
              labId={validLab ? labId : ""}
              token={token}
              active={tab === "history"}
              statuses={statuses}
            />
          </div>
        </section>

        <div
          className="solve-divider"
          role="separator"
          tabIndex={0}
          aria-label="Độ rộng cột đề bài"
          aria-orientation="vertical"
          aria-controls="solve-info"
          aria-valuemin={minSplit}
          aria-valuemax={maxSplit}
          aria-valuenow={split}
          aria-valuetext={`${split}%`}
          title="Kéo để chỉnh độ rộng. Nhấp đúp để đặt lại."
          onDoubleClick={() => setSplit(defaultSplit)}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.focus();
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const handle = event.currentTarget;
            if (!handle.hasPointerCapture(event.pointerId)) return;
            const bounds = handle.parentElement?.getBoundingClientRect();
            if (!bounds?.width) return;
            setSplit(
              clampSplit(
                ((event.clientX - bounds.left - handle.offsetWidth / 2) /
                  bounds.width) *
                  100,
              ),
            );
          }}
          onKeyDown={(event) => {
            const next = {
              ArrowLeft: split - 3,
              ArrowRight: split + 3,
              Home: minSplit,
              End: maxSplit,
            }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            setSplit(clampSplit(next));
          }}
        />

        <form
          className="solve-panel solve-editor"
          id="solve-form"
          onSubmit={submit}
          aria-label="Soạn mã nguồn"
        >
          <div className="solve-editor-toolbar">
            <span className="solve-file">
              <CodeXml size={20} aria-hidden="true" /> main.cpp{" "}
              <small>C++17</small>
            </span>
            <div className="solve-editor-actions">
              <button
                type="button"
                disabled={busy || Boolean(source.trim())}
                onClick={() => setSource(sampleCode)}
              >
                Mã mẫu
              </button>
              <label className="solve-upload" data-disabled={busy}>
                <Upload size={15} aria-hidden="true" /> Tải tệp
                <input
                  type="file"
                  aria-label="Tải tệp mã nguồn"
                  accept=".cpp,.cc,.cxx,.txt"
                  onChange={upload}
                  disabled={busy}
                />
              </label>
            </div>
          </div>
          <CodeMirror
            className="solve-codemirror"
            onCreateEditor={(view) =>
              view.contentDOM.setAttribute("aria-label", "Mã nguồn C++")
            }
            value={source}
            onChange={setSource}
            height="100%"
            theme={theme === "dark" ? editorDarkTheme : "light"}
            extensions={theme === "dark" ? darkCppExtensions : cppExtensions}
            editable={!fileBusy}
            indentWithTab={false}
            basicSetup={{ foldGutter: false }}
            placeholder="// Nhập mã nguồn C++17"
          />
          {error && (
            <p className="solve-error" role="alert">
              {error}
            </p>
          )}
          <div className="solve-editor-footer">
            <span>UTF-8</span>
            <span className={bytes > maxBytes ? "solve-error-text" : undefined}>
              {bytes.toLocaleString("vi-VN")} / 65.536 byte
            </span>
          </div>
        </form>
      </div>
    </main>
  );
}

function WorkspaceBack({ to }: { to: string }) {
  return (
    <Link className="solve-back" to={to} aria-label="Quay lại" title="Quay lại">
      <ChevronLeft size={25} aria-hidden="true" />
      <img src={logoUrl} alt="" width={30} height={30} />
    </Link>
  );
}

function LabPicker({
  token,
  currentLab,
  selected,
  busy,
  onSelect,
}: {
  token: string;
  currentLab?: LabSummary;
  selected: string;
  busy: boolean;
  onSelect: (labId: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState("");
  const [showClassFilter, setShowClassFilter] = useState(false);
  const [classId, setClassId] = useState("");
  const labsQuery = useInfiniteLabs(
    token,
    { classId: classId || undefined },
    expanded,
  );
  const classesQuery = useInfiniteClasses(token, expanded && showClassFilter);
  const classes = classesQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const labs = labsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const availableLabs =
    currentLab &&
    (!classId || currentLab.classId === classId) &&
    !labs.some((lab) => lab.labId === selected)
      ? [currentLab, ...labs]
      : labs;
  const query = search.trim().toLocaleLowerCase("vi-VN");
  const matches = availableLabs.filter((lab) =>
    [lab.title, lab.className, lab.labId].some((text) =>
      text.toLocaleLowerCase("vi-VN").includes(query),
    ),
  );

  function close() {
    dialog.current?.close();
  }

  return (
    <>
      <button
        ref={trigger}
        className="solve-list-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={expanded}
        aria-controls="solve-lab-picker"
        onClick={() => {
          dialog.current?.showModal();
          setExpanded(true);
          searchInput.current?.focus();
        }}
      >
        <List size={16} aria-hidden="true" /> Bài lab
      </button>
      <dialog
        ref={dialog}
        id="solve-lab-picker"
        className="solve-lab-dialog"
        aria-labelledby="solve-lab-picker-title"
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          close();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        onClose={() => {
          setExpanded(false);
          setSearch("");
          setShowClassFilter(false);
          trigger.current?.focus();
        }}
      >
        <div className="solve-lab-drawer">
          <header className="solve-drawer-header">
            <h2 id="solve-lab-picker-title">Danh sách bài lab</h2>
            <button
              type="button"
              onClick={close}
              aria-label="Đóng danh sách bài lab"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          <div className="solve-drawer-controls">
            <label className="solve-lab-search">
              <Search size={14} aria-hidden="true" />
              <input
                ref={searchInput}
                type="search"
                aria-label="Tìm bài lab"
                placeholder="Tìm bài lab"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="solve-filter-toggle"
              aria-label="Lọc theo lớp"
              title="Lọc theo lớp"
              aria-controls="solve-class-filter"
              aria-expanded={showClassFilter}
              data-active={Boolean(classId)}
              onClick={() => setShowClassFilter((open) => !open)}
            >
              <Filter size={15} aria-hidden="true" />
            </button>
          </div>
          <div
            className="solve-class-filter"
            id="solve-class-filter"
            hidden={!showClassFilter}
          >
            <label>
              Lớp
              <select
                value={classId}
                disabled={classesQuery.isLoading}
                onChange={(event) => setClassId(event.target.value)}
              >
                <option value="">Tất cả lớp</option>
                {classes.map((item) => (
                  <option key={item.classId} value={item.classId}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            {classesQuery.isError ? (
              <button
                type="button"
                className="solve-link"
                onClick={() => void classesQuery.refetch()}
              >
                Thử tải lại danh sách lớp
              </button>
            ) : (
              classesQuery.hasNextPage && (
                <button
                  type="button"
                  className="solve-link"
                  disabled={classesQuery.isFetchingNextPage}
                  onClick={() => void classesQuery.fetchNextPage()}
                >
                  Tải thêm lớp
                </button>
              )
            )}
          </div>
          <div className="solve-drawer-content">
            {labsQuery.isLoading && <p role="status">Đang tải danh sách…</p>}
            {!labsQuery.isLoading &&
              !labsQuery.isError &&
              matches.length === 0 && (
                <p role="status">
                  {query
                    ? "Không tìm thấy bài lab trong danh sách đã tải."
                    : "Chưa có bài lab."}
                </p>
              )}
            {matches.length > 0 && (
              <ul className="solve-drawer-list">
                {matches.map((lab) => (
                  <li key={lab.labId}>
                    <button
                      type="button"
                      aria-current={lab.labId === selected ? "true" : undefined}
                      disabled={busy}
                      onClick={() => {
                        close();
                        if (lab.labId !== selected) onSelect(lab.labId);
                      }}
                    >
                      <span className="solve-drawer-lab-name">
                        <strong>{lab.title}</strong>
                        <small>{lab.className}</small>
                      </span>
                      <span className={`solve-lab-tag tag-${lab.availability}`}>
                        {labAvailabilityLabels[lab.availability]}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {labsQuery.isError ? (
              <p role="alert">
                Không tải được danh sách.{" "}
                <button
                  type="button"
                  className="solve-link"
                  onClick={() => void labsQuery.refetch()}
                >
                  Thử lại
                </button>
              </p>
            ) : (
              labsQuery.hasNextPage && (
                <button
                  type="button"
                  className="solve-link"
                  disabled={labsQuery.isFetchingNextPage}
                  onClick={() => void labsQuery.fetchNextPage()}
                >
                  {labsQuery.isFetchingNextPage
                    ? "Đang tải thêm…"
                    : "Tải thêm bài lab"}
                </button>
              )
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}

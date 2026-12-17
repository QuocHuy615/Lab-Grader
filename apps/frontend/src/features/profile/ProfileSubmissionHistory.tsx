import { useState } from "react";
import { CheckSquare, ChevronRight, List } from "lucide-react";
import { Link } from "react-router-dom";
import {
  apiErrorMessage,
  dateTime,
  ReadState,
} from "@/features/catalog/CatalogUi";
import type { SubmissionHistoryItem } from "@/features/submissions/types";
import { useQuerySubmissionHistory } from "@/hooks";

const tabs = [
  { id: "ac", label: "AC gần đây", icon: CheckSquare },
  { id: "all", label: "Mọi kết quả", icon: List },
] as const;

const statuses: Record<SubmissionHistoryItem["status"], string> = {
  queued: "Chờ chấm",
  running: "Đang chấm",
  completed: "Hoàn tất",
  failed: "Xử lý thất bại",
};

export function ProfileSubmissionHistory({ token }: { token: string }) {
  const [active, setActive] = useState<(typeof tabs)[number]["id"]>("ac");
  const history = useQuerySubmissionHistory({}, token);
  const items = history.data?.items ?? [];
  const visible = (
    active === "ac" ? items.filter((item) => item.verdict === "AC") : items
  ).slice(0, 5);

  return (
    <section
      className="profile-card profile-history"
      aria-labelledby="profile-history-title"
    >
      <header className="profile-history-header">
        <h2 id="profile-history-title">Lịch sử nộp bài</h2>
        <Link className="profile-history-more" to="/submissions/history">
          Xem toàn bộ <ChevronRight aria-hidden="true" size={16} />
        </Link>
      </header>
      <div
        className="profile-history-tabs"
        role="tablist"
        aria-label="Lọc bài nộp gần đây"
        onKeyDown={(event) => {
          let next: typeof active;
          switch (event.key) {
            case "ArrowLeft":
            case "ArrowRight":
              next = active === "ac" ? "all" : "ac";
              break;
            case "Home":
              next = "ac";
              break;
            case "End":
              next = "all";
              break;
            default:
              return;
          }
          event.preventDefault();
          setActive(next);
          event.currentTarget
            .querySelector<HTMLButtonElement>(`#profile-history-tab-${next}`)
            ?.focus();
        }}
      >
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`profile-history-tab-${id}`}
            aria-selected={active === id}
            aria-controls={`profile-history-panel-${id}`}
            tabIndex={active === id ? 0 : -1}
            onClick={() => setActive(id)}
          >
            <Icon aria-hidden="true" size={16} /> {label}
          </button>
        ))}
      </div>
      {tabs.map(({ id }) => (
        <div
          key={id}
          id={`profile-history-panel-${id}`}
          aria-labelledby={`profile-history-tab-${id}`}
          role="tabpanel"
          tabIndex={0}
          hidden={active !== id}
        >
          {id === active && (
            <>
              <ReadState
                loading={history.isLoading}
                error={history.isError ? apiErrorMessage(history.error) : ""}
                retry={() => void history.refetch()}
              />
              {history.isSuccess &&
                (visible.length > 0 ? (
                  <ul className="profile-history-list">
                    {visible.map((item) => (
                      <li key={item.submissionId}>
                        <Link
                          to={`/submissions/history?labId=${encodeURIComponent(item.labId)}`}
                        >
                          <span className="profile-history-lab">
                            <strong>{item.labTitle}</strong>
                            <small>{item.className}</small>
                          </span>
                          <span className="profile-history-meta">
                            <span
                              className="profile-history-status"
                              data-accepted={item.verdict === "AC"}
                            >
                              {item.verdict ?? statuses[item.status]}
                            </span>
                            <time dateTime={item.submittedAt}>
                              {dateTime(item.submittedAt)}
                            </time>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="profile-history-empty">
                    {items.length
                      ? "Không có kết quả AC trong các lượt nộp gần đây."
                      : "Bạn chưa có bài nộp."}
                  </p>
                ))}
            </>
          )}
        </div>
      ))}
    </section>
  );
}

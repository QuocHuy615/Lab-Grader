import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuerySubmissionHistory } from "../../../hooks";
import type { SubmissionReceipt } from "../types";

export function SubmissionHistoryTab({
  labId,
  token,
  active,
  statuses,
}: {
  labId: string;
  token: string;
  active: boolean;
  statuses: Record<SubmissionReceipt["status"], string>;
}) {
  const [cursors, setCursors] = useState<string[]>([]);
  const history = useQuerySubmissionHistory(
    { labId, after: cursors.at(-1) },
    token,
    active && Boolean(labId),
  );
  const page = history.data;

  if (!labId) return <p>Chọn một bài lab để xem lịch sử nộp bài.</p>;
  if (history.isLoading) return <p role="status">Đang tải lịch sử nộp bài…</p>;
  if (history.isError)
    return (
      <p role="alert">
        Không tải được lịch sử.{" "}
        <button
          type="button"
          className="solve-link"
          onClick={() => void history.refetch()}
        >
          Thử lại
        </button>
      </p>
    );

  return (
    <>
      <Link
        className="solve-link"
        to={`/submissions/history?labId=${encodeURIComponent(labId)}`}
      >
        Mở trang lịch sử
      </Link>
      {page?.items.length ? (
        <ul className="solve-history-list">
          {page.items.map((item) => (
            <li key={item.submissionId}>
              <div className="solve-history-row">
                <span className="solve-history-entry">
                  <time dateTime={item.submittedAt}>
                    {new Date(item.submittedAt).toLocaleString("vi-VN")}
                  </time>
                </span>
                <div className="solve-history-tags">
                  {item.countedState && (
                    <span
                      className="solve-history-tag"
                      data-tone={item.countedState}
                    >
                      {item.countedState === "final" ? "Đã chốt" : "Tạm tính"}
                    </span>
                  )}
                  <span
                    className="solve-history-tag solve-history-outcome"
                    data-tone={item.verdict ?? item.status}
                  >
                    <span className="solve-tag-dot" aria-hidden="true" />
                    {item.verdict ?? statuses[item.status]}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="solve-empty">Bạn chưa có bài nộp cho lab này.</p>
      )}
      {(cursors.length > 0 || page?.nextCursor) && (
        <nav
          className="solve-history-pagination"
          aria-label="Phân trang lịch sử nộp bài"
        >
          <button
            className="solve-link"
            type="button"
            disabled={!cursors.length || history.isFetching}
            onClick={() => setCursors((previous) => previous.slice(0, -1))}
          >
            Trang trước
          </button>
          <button
            className="solve-link"
            type="button"
            disabled={!page?.nextCursor || history.isFetching}
            onClick={() => {
              const next = page?.nextCursor;
              if (next) setCursors((previous) => [...previous, next]);
            }}
          >
            Trang sau
          </button>
        </nav>
      )}
    </>
  );
}

import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { API_ROUTE } from "@/constants";
import { ApiError } from "@/services";
import { decideAppeal, getLabAppeals } from "@/services/apis/appeals";
import { AppealStatus } from "./AppealStatus";
import type { AppealOutcome, AppealRecord } from "./types";

function DecisionForm({
  labId,
  appeal,
  refresh,
}: {
  labId: string;
  appeal: AppealRecord;
  refresh: () => Promise<unknown>;
}) {
  const [outcome, setOutcome] = useState<AppealOutcome | "">("");
  const [reason, setReason] = useState("");
  const length = Array.from(reason.trim()).length;
  const mutation = useMutation({
    mutationFn: (decision: AppealOutcome) =>
      decideAppeal(labId, appeal.appealId, decision, reason.trim()),
    onSuccess: refresh,
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) void refresh();
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!outcome || length < 1 || length > 1000 || mutation.isPending) return;
    mutation.mutate(outcome);
  }

  return (
    <form onSubmit={submit} className="grid gap-2">
      <label className="text-sm">
        Quyết định
        <select
          className="block rounded-md border border-slate-300 bg-white p-1.5"
          value={outcome}
          onChange={(event) => {
            const value = event.target.value;
            setOutcome(
              value === "accepted" || value === "rejected" ? value : "",
            );
          }}
          disabled={mutation.isPending}
          required
        >
          <option value="">Chọn quyết định</option>
          <option value="accepted">Chấp nhận và gỡ khoản trừ</option>
          <option value="rejected">Bác và giữ khoản trừ</option>
        </select>
      </label>
      <label className="text-sm">
        Lý do gửi cho sinh viên
        <textarea
          className="block w-full rounded-md border border-slate-300 bg-white p-2"
          rows={2}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          disabled={mutation.isPending}
          required
        />
      </label>
      <p className="text-xs m-0 text-slate-600">{length}/1000 ký tự</p>
      {mutation.isError && (
        <p role="alert" className="text-sm text-rose-800 m-0">
          {mutation.error instanceof ApiError && mutation.error.status === 409
            ? "Khiếu nại đã được xử lý hoặc khoản trừ đã thay đổi. Hãy tải lại danh sách."
            : "Không lưu được quyết định. Hãy thử lại sau."}
        </p>
      )}
      {mutation.isSuccess && (
        <p role="status" className="text-sm text-emerald-800 m-0">
          Đã lưu quyết định.
        </p>
      )}
      <button
        type="submit"
        className="btn btn-primary justify-self-start"
        disabled={
          !outcome ||
          length < 1 ||
          length > 1000 ||
          mutation.isPending ||
          mutation.isSuccess
        }
      >
        {mutation.isPending ? "Đang lưu…" : "Lưu quyết định"}
      </button>
    </form>
  );
}

export function LabAppealPanel({
  labId,
  token,
}: {
  labId: string;
  token: string;
}) {
  const appeals = useInfiniteQuery({
    queryKey: [API_ROUTE.APPEALS.LIST.API_KEY, labId, token],
    queryFn: ({ pageParam, signal }) => getLabAppeals(labId, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const items = appeals.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section
      aria-label="Khiếu nại sau công bố"
      className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 text-slate-800"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold m-0">Khiếu nại sau công bố</h2>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={appeals.isFetching}
          onClick={() => void appeals.refetch()}
        >
          Tải lại khiếu nại
        </button>
      </div>
      {appeals.isPending && <p role="status">Đang tải khiếu nại…</p>}
      {appeals.isError && (
        <p role="alert">Không tải được danh sách khiếu nại.</p>
      )}
      {appeals.isSuccess && items.length === 0 && (
        <p>Chưa có khiếu nại cho lab này.</p>
      )}
      <ul className="space-y-3 m-0 p-0 list-none">
        {items.map((appeal) => (
          <li
            key={appeal.appealId}
            className="grid gap-2 rounded-md border border-slate-200 p-3"
          >
            <p className="m-0 text-xs text-slate-600 break-all">
              Bài nộp: {appeal.submissionId}
            </p>
            <AppealStatus appeal={appeal} />
            {appeal.reviewId && (
              <Link
                className="justify-self-start text-sm font-semibold text-emerald-800 underline"
                to={`/reviews/${encodeURIComponent(labId)}/${encodeURIComponent(appeal.reviewId)}`}
              >
                Xem mã nguồn và bằng chứng gốc
              </Link>
            )}
            {appeal.status === "pending" && (
              <DecisionForm
                labId={labId}
                appeal={appeal}
                refresh={appeals.refetch}
              />
            )}
          </li>
        ))}
      </ul>
      {appeals.hasNextPage && (
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={appeals.isFetching}
          onClick={() => void appeals.fetchNextPage()}
        >
          Xem thêm khiếu nại
        </button>
      )}
    </section>
  );
}

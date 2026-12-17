import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Link } from "react-router-dom";
import { API_ROUTE } from "@/constants";
import { useAuth } from "@/features/auth/AuthProvider";
import type { Session, SessionUser } from "@/features/auth/types";
import { apiErrorMessage, ReadState } from "@/features/catalog/CatalogUi";
import type { LabSummary } from "@/features/catalog/types";
import { getLabs } from "@/services/apis";
import { deadlineTime, monthGrid, shiftMonth, vietnamDay } from "./calendar";
import { ProfileSubmissionHistory } from "./ProfileSubmissionHistory";
import "./profile.css";

const roleLabels = {
  student: "Sinh viên",
  ta: "Trợ giảng",
  admin: "Quản trị viên",
};
const weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

async function loadDeadlineLabs(signal: AbortSignal) {
  const labs: LabSummary[] = [];
  const cursors = new Set<string>();
  let after: string | undefined;
  do {
    const page = await getLabs({ after }, signal);
    labs.push(...page.items);
    after = page.nextCursor ?? undefined;
    if (after) {
      if (cursors.has(after)) throw new Error("Repeated lab catalog cursor.");
      cursors.add(after);
    }
  } while (after);
  return labs;
}

export function ProfilePage() {
  const { session } = useAuth();
  if (!session) {
    return (
      <section className="form-card">
        <h1>Trang cá nhân</h1>
        <p>Đăng nhập để xem thông tin tài khoản và lịch hạn nộp.</p>
        <Link
          className="btn btn-primary"
          to="/login"
          state={{ returnTo: "/profile" }}
        >
          Đăng nhập
        </Link>
      </section>
    );
  }

  return (
    <div className="profile-page">
      <header className="profile-title">
        <h1>Trang cá nhân</h1>
      </header>
      <div className="profile-layout">
        <ProfileCard user={session.user} />
        <div className="profile-schedule" key={session.user.userId}>
          <DeadlineCalendar session={session} />
          {session.user.role === "student" && (
            <ProfileSubmissionHistory token={session.token} />
          )}
        </div>
      </div>
    </div>
  );
}

function ProfileCard({ user }: { user: SessionUser }) {
  const name = user.fullName?.trim() || user.email.split("@")[0] || user.email;
  return (
    <aside
      className="profile-card profile-identity"
      aria-label="Thông tin tài khoản"
    >
      <div className="profile-identity-body">
        <header className="profile-identity-heading">
          <div className="profile-avatar" aria-hidden="true">
            {name.slice(0, 1).toLocaleUpperCase("vi-VN")}
          </div>
          <div className="profile-identity-text">
            <h2>{name}</h2>
            <p>{user.email}</p>
            <span className="profile-role">{roleLabels[user.role]}</span>
          </div>
        </header>
        {user.userCode && (
          <dl className="profile-account-code">
            <dt>Mã tài khoản</dt>
            <dd>{user.userCode}</dd>
          </dl>
        )}
        {user.role !== "admin" && user.classIds.length > 0 && (
          <section className="profile-classes">
            <h3>Lớp học</h3>
            <ul>
              {user.classIds.map((id) => (
                <li key={id}>
                  <Link to={`/classes/${encodeURIComponent(id)}`}>{id}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </aside>
  );
}

function DeadlineCalendar({ session }: { session: Session }) {
  const today = vietnamDay(new Date());
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const canSeeLabs = session.user.role !== "admin";
  const labs = useQuery({
    queryKey: [
      API_ROUTE.LABS.LIST.API_KEY,
      "profile-deadlines",
      session.user.userId,
      session.user.role,
    ],
    queryFn: ({ signal }) => loadDeadlineLabs(signal),
    enabled: canSeeLabs,
  });
  const grid = monthGrid(month);
  const byDay = new Map<string, LabSummary[]>();
  const monthLabs = (labs.data ?? [])
    .map((lab) => ({ lab, day: vietnamDay(new Date(lab.deadline)) }))
    .filter(({ day }) => day.startsWith(month))
    .sort((a, b) => Date.parse(a.lab.deadline) - Date.parse(b.lab.deadline));
  for (const entry of monthLabs) {
    const list = byDay.get(entry.day) ?? [];
    list.push(entry.lab);
    byDay.set(entry.day, list);
  }
  const displayed = selectedDay
    ? monthLabs.filter(({ day }) => day === selectedDay)
    : monthLabs;
  const error = labs.isError ? apiErrorMessage(labs.error) : "";

  function changeMonth(next: string) {
    setMonth(next);
    setSelectedDay(null);
  }

  return (
    <>
      <section
        className="profile-card profile-calendar"
        aria-labelledby="profile-calendar-title"
      >
        <header className="profile-calendar-header">
          <div className="profile-calendar-caption">
            <span className="profile-calendar-icon">
              <CalendarDays aria-hidden="true" size={20} />
            </span>
            <div>
              <h2 id="profile-calendar-title">Lịch hạn nộp</h2>
              <p>Giờ Việt Nam (UTC+7)</p>
            </div>
          </div>
          <div className="profile-month-actions">
            <button
              type="button"
              onClick={() => changeMonth(shiftMonth(month, -1))}
              aria-label="Tháng trước"
            >
              <ChevronLeft aria-hidden="true" size={18} />
            </button>
            <button type="button" onClick={() => changeMonth(currentMonth)}>
              Hôm nay
            </button>
            <button
              type="button"
              onClick={() => changeMonth(shiftMonth(month, 1))}
              aria-label="Tháng sau"
            >
              <ChevronRight aria-hidden="true" size={18} />
            </button>
          </div>
        </header>
        <h3 className="profile-month" aria-live="polite">
          {grid.title}
        </h3>
        <div className="profile-calendar-grid">
          {weekdays.map((weekday) => (
            <span className="profile-weekday" key={weekday}>
              {weekday}
            </span>
          ))}
          {Array.from({ length: grid.leading }, (_, i) => (
            <span aria-hidden="true" key={`blank-${i}`} />
          ))}
          {grid.days.map(({ day, key }) => {
            const count = byDay.get(key)?.length ?? 0;
            return (
              <button
                key={key}
                type="button"
                className="profile-day"
                data-deadline={count > 0}
                aria-current={key === today ? "date" : undefined}
                aria-pressed={key === selectedDay}
                aria-label={`Ngày ${day}, ${grid.title}${count ? `, ${count} hạn nộp` : ""}`}
                onClick={() => setSelectedDay(key === selectedDay ? null : key)}
              >
                <span>{day}</span>
                {count > 0 && (
                  <span className="profile-deadline-dot" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
        {canSeeLabs && (
          <p className="profile-legend">
            <span className="profile-deadline-dot" aria-hidden="true" /> Có hạn
            nộp
          </p>
        )}
      </section>

      <section
        className="profile-card profile-agenda"
        aria-labelledby="profile-agenda-title"
      >
        <header>
          <h2 id="profile-agenda-title">
            {selectedDay
              ? `Hạn nộp ngày ${Number(selectedDay.slice(-2))}`
              : "Hạn nộp trong tháng"}
          </h2>
          {selectedDay && (
            <button type="button" onClick={() => setSelectedDay(null)}>
              Xem cả tháng
            </button>
          )}
        </header>
        {canSeeLabs ? (
          <>
            <ReadState
              loading={labs.isLoading}
              error={error}
              retry={() => void labs.refetch()}
            />
            {labs.isSuccess && displayed.length === 0 && (
              <p>
                {selectedDay
                  ? "Ngày này không có hạn nộp."
                  : "Tháng này không có hạn nộp."}
              </p>
            )}
            {labs.isSuccess && displayed.length > 0 && (
              <ul>
                {displayed.map(({ lab, day }) => (
                  <li key={lab.labId}>
                    <Link to={`/labs/${encodeURIComponent(lab.labId)}`}>
                      <span className="profile-agenda-date">
                        {day.slice(8)}/{day.slice(5, 7)}
                      </span>
                      <span className="profile-agenda-lab">
                        <strong>{lab.title}</strong>
                        <small>{lab.className}</small>
                      </span>
                      <time dateTime={lab.deadline}>
                        {deadlineTime(lab.deadline)}
                      </time>
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p>Lịch bài lab dành cho sinh viên và trợ giảng.</p>
        )}
      </section>
    </>
  );
}

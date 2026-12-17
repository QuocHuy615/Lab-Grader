const vietnam = "Asia/Ho_Chi_Minh";
const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: vietnam,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const monthFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});
const timeFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: vietnam,
  hour: "2-digit",
  minute: "2-digit",
});

export function vietnamDay(date: Date): string {
  const parts = dayFormat.formatToParts(date);
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function shiftMonth(month: string, offset: number): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

export function monthGrid(month: string) {
  const first = new Date(`${month}-01T00:00:00Z`);
  const next = new Date(`${shiftMonth(month, 1)}-01T00:00:00Z`);
  next.setUTCDate(0);
  const leading = (first.getUTCDay() + 6) % 7;
  return {
    title: monthFormat.format(first),
    leading,
    days: Array.from({ length: next.getUTCDate() }, (_, i) => {
      const day = i + 1;
      return { day, key: `${month}-${String(day).padStart(2, "0")}` };
    }),
  };
}

export function deadlineTime(deadline: string): string {
  return timeFormat.format(new Date(deadline));
}

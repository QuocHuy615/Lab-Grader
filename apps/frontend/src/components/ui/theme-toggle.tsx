import { Moon, Sun } from "lucide-react";
import { selectTheme, setTheme } from "@/features/theme/themeSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useAppSelector(selectTheme);
  const dispatch = useAppDispatch();
  const isDark = theme === "dark";
  const label = isDark ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối";

  return (
    <button
      type="button"
      onClick={() => dispatch(setTheme(isDark ? "light" : "dark"))}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className={
        "inline-flex items-center justify-center w-9 h-9 rounded-full border " +
        "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 " +
        "hover:text-emerald-600 dark:border-[var(--color-border)] " +
        "dark:bg-[var(--color-bg-subtle)] dark:text-[var(--color-text-main)] " +
        "dark:hover:bg-[var(--color-sidebar-hover)] dark:hover:text-emerald-400 " +
        "transition-colors cursor-pointer focus-visible:outline-2 " +
        "focus-visible:outline-emerald-500 focus-visible:outline-offset-2 shrink-0 " +
        `${className}`
      }
    >
      {isDark ? (
        <Sun className="w-4 h-4" aria-hidden="true" />
      ) : (
        <Moon className="w-4 h-4" aria-hidden="true" />
      )}
    </button>
  );
}

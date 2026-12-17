import { useLayoutEffect } from "react";
import { useAppSelector } from "@/store/hooks";
import { selectTheme, themeStorageKey } from "./themeSlice";

export function ThemeSync() {
  const theme = useAppSelector(selectTheme);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#0b0b0b" : "#163c34");
    try {
      window.localStorage.setItem(themeStorageKey, theme);
    } catch {
      // The visible theme still works when storage is unavailable.
    }
  }, [theme]);

  return null;
}

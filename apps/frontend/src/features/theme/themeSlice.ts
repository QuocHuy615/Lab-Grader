import { createSlice } from "@reduxjs/toolkit";
import type { RootState } from "@/store/store";

type Theme = "light" | "dark";
export const themeStorageKey = "leetkob_theme";

function initialTheme(): Theme {
  if (typeof window === "undefined") return "light";
  try {
    const stored = window.localStorage.getItem(themeStorageKey);
    if (stored === "dark" || stored === "light") return stored;
  } catch {
    // The system preference still applies when storage is unavailable.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

const themeSlice = createSlice({
  name: "theme",
  initialState: initialTheme,
  reducers: {
    toggleTheme: (theme) => (theme === "dark" ? "light" : "dark"),
  },
});

export const { toggleTheme } = themeSlice.actions;
export const themeReducer = themeSlice.reducer;

export const selectTheme = (state: RootState) => state.theme;

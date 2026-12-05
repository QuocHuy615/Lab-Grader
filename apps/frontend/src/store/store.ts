import { configureStore } from "@reduxjs/toolkit";
import { themeReducer } from "@/features/theme/themeSlice";

export const store = configureStore({
  reducer: { theme: themeReducer },
  devTools: import.meta.env.DEV,
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

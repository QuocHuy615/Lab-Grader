import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { RootState } from "@/store/store";
import type { Session } from "./types";

export type SessionProfile = Pick<Session, "user" | "expiresAt">;

type Restoration =
  { status: "restoring" | "ready" } | { status: "failed"; message: string };

interface AuthState {
  profile: SessionProfile | null;
  restoration: Restoration;
}

const initialState: AuthState = {
  profile: null,
  restoration: { status: "restoring" },
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setSessionRestoration(state, { payload }: PayloadAction<Restoration>) {
      state.restoration = payload;
    },
    setSessionProfile(
      state,
      { payload }: PayloadAction<SessionProfile | null>,
    ) {
      state.profile = payload;
      state.restoration = { status: "ready" };
    },
  },
});

export const { setSessionProfile, setSessionRestoration } = authSlice.actions;
export const authReducer = authSlice.reducer;

export const selectSessionProfile = (state: RootState) => state.auth.profile;
export const selectSessionRestoration = (state: RootState) =>
  state.auth.restoration;

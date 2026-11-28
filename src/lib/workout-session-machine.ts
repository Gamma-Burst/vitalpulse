export type WorkoutSessionPhase =
  | "idle"
  | "preview"
  | "ready"
  | "running"
  | "paused"
  | "summary"
  | "saved";

export interface WorkoutSessionMachineState {
  phase: WorkoutSessionPhase;
  exerciseId: string | null;
  startedAtMs: number | null;
  accumulatedMs: number;
  savedSessionId: string | null;
}

export const INITIAL_WORKOUT_SESSION_STATE: WorkoutSessionMachineState = {
  phase: "idle",
  exerciseId: null,
  startedAtMs: null,
  accumulatedMs: 0,
  savedSessionId: null,
};

export function openPreviewSession(exerciseId: string): WorkoutSessionMachineState {
  return {
    phase: "preview",
    exerciseId,
    startedAtMs: null,
    accumulatedMs: 0,
    savedSessionId: null,
  };
}

export function openReadySession(exerciseId: string): WorkoutSessionMachineState {
  return {
    phase: "ready",
    exerciseId,
    startedAtMs: null,
    accumulatedMs: 0,
    savedSessionId: null,
  };
}

export function startSessionTimer(
  state: WorkoutSessionMachineState,
  nowMs: number = Date.now()
): WorkoutSessionMachineState {
  if (!state.exerciseId) return state;
  if (state.phase === "running") return state;
  return {
    ...state,
    phase: "running",
    startedAtMs: nowMs,
    accumulatedMs: state.phase === "paused" ? state.accumulatedMs : 0,
    savedSessionId: null,
  };
}

export function pauseSessionTimer(
  state: WorkoutSessionMachineState,
  nowMs: number = Date.now()
): WorkoutSessionMachineState {
  if (state.phase !== "running" || state.startedAtMs === null) return state;
  const delta = Math.max(0, nowMs - state.startedAtMs);
  return {
    ...state,
    phase: "paused",
    startedAtMs: null,
    accumulatedMs: state.accumulatedMs + delta,
  };
}

export function resumeSessionTimer(
  state: WorkoutSessionMachineState,
  nowMs: number = Date.now()
): WorkoutSessionMachineState {
  if (state.phase !== "paused") return state;
  return {
    ...state,
    phase: "running",
    startedAtMs: nowMs,
  };
}

export function getElapsedMs(
  state: WorkoutSessionMachineState,
  nowMs: number = Date.now()
): number {
  if (state.phase === "idle" || state.phase === "preview" || state.phase === "ready") {
    return 0;
  }
  const activeDelta =
    state.phase === "running" && state.startedAtMs !== null
      ? Math.max(0, nowMs - state.startedAtMs)
      : 0;
  return state.accumulatedMs + activeDelta;
}

export function getElapsedSeconds(
  state: WorkoutSessionMachineState,
  nowMs: number = Date.now()
): number {
  return Math.floor(getElapsedMs(state, nowMs) / 1000);
}

export function finishSessionToSummary(
  state: WorkoutSessionMachineState,
  nowMs: number = Date.now()
): WorkoutSessionMachineState {
  if (state.phase !== "running" && state.phase !== "paused" && state.phase !== "ready") {
    return state;
  }
  const totalMs =
    state.phase === "ready" ? 0 : getElapsedMs(state, nowMs);
  return {
    ...state,
    phase: "summary",
    startedAtMs: null,
    accumulatedMs: totalMs,
  };
}

export function cancelSession(): WorkoutSessionMachineState {
  return { ...INITIAL_WORKOUT_SESSION_STATE };
}

export function markSessionSaved(
  state: WorkoutSessionMachineState,
  sessionId: string
): { state: WorkoutSessionMachineState; shouldPersist: boolean } {
  if (!state.exerciseId) {
    return { state, shouldPersist: false };
  }
  // Empêche tout double enregistrement (double-clic ou double validation)
  if (state.savedSessionId !== null || state.phase === "saved" || state.phase === "preview") {
    return { state, shouldPersist: false };
  }
  return {
    state: {
      ...state,
      phase: "saved",
      startedAtMs: null,
      savedSessionId: sessionId,
    },
    shouldPersist: true,
  };
}

export function formatChronoMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

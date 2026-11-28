import { describe, expect, it } from "vitest";
import {
  cancelSession,
  finishSessionToSummary,
  formatChronoMmSs,
  getElapsedSeconds,
  markSessionSaved,
  openPreviewSession,
  openReadySession,
  pauseSessionTimer,
  resumeSessionTimer,
  startSessionTimer,
} from "@/lib/workout-session-machine";

describe("workout-session-machine", () => {
  it("never records a workout when opening 3D preview and closing/canceling", () => {
    const preview = openPreviewSession("sos-breathing-mobility");
    expect(preview.phase).toBe("preview");
    expect(preview.startedAtMs).toBeNull();
    expect(getElapsedSeconds(preview, Date.now() + 120_000)).toBe(0);

    // Tentative accidentelle de marquer une preview comme sauvegardée : refusée
    const guard = markSessionSaved(preview, "wo-fake");
    expect(guard.shouldPersist).toBe(false);

    const closed = cancelSession();
    expect(closed.phase).toBe("idle");
    expect(closed.savedSessionId).toBeNull();
  });

  it("separates ready -> running -> pause -> resume -> summary -> single saved session", () => {
    const ready = openReadySession("sos-wall-pushups-sitstand");
    expect(ready.phase).toBe("ready");

    const started = startSessionTimer(ready, 10_000);
    expect(started.phase).toBe("running");
    expect(getElapsedSeconds(started, 75_000)).toBe(65);

    const paused = pauseSessionTimer(started, 75_000);
    expect(paused.phase).toBe("paused");
    expect(getElapsedSeconds(paused, 200_000)).toBe(65);

    const resumed = resumeSessionTimer(paused, 200_000);
    expect(resumed.phase).toBe("running");
    expect(getElapsedSeconds(resumed, 255_000)).toBe(120);

    const summary = finishSessionToSummary(resumed, 255_000);
    expect(summary.phase).toBe("summary");
    expect(getElapsedSeconds(summary, 500_000)).toBe(120);
    expect(formatChronoMmSs(120)).toBe("02:00");

    const firstSave = markSessionSaved(summary, "wo-real-1");
    expect(firstSave.shouldPersist).toBe(true);
    expect(firstSave.state.phase).toBe("saved");

    // Double clic / double soumission bloquée
    const secondSave = markSessionSaved(firstSave.state, "wo-real-2");
    expect(secondSave.shouldPersist).toBe(false);
    expect(secondSave.state.savedSessionId).toBe("wo-real-1");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteVitalPulseDatabase } from "@/lib/storage-db";

interface MockDeleteRequest {
  onsuccess: (() => void) | null;
  onerror: (() => void) | null;
  onblocked: (() => void) | null;
  error?: { message?: string } | null;
}

describe("deleteVitalPulseDatabase (RGPD confirmed IDB purge)", () => {
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as Record<string, unknown>).window;
    delete (globalThis as Record<string, unknown>).indexedDB;
  });

  function setupMockIdb(trigger: (req: MockDeleteRequest) => void) {
    (globalThis as Record<string, unknown>).window = globalThis;
    (globalThis as Record<string, unknown>).indexedDB = {
      deleteDatabase: () => {
        const req: MockDeleteRequest = {
          onsuccess: null,
          onerror: null,
          onblocked: null,
          error: null,
        };
        setTimeout(() => trigger(req), 0);
        return req;
      },
    };
  }

  it("returns confirmed ONLY when onsuccess fires", async () => {
    setupMockIdb((req) => req.onsuccess?.());
    const res = await deleteVitalPulseDatabase(500);
    expect(res.status).toBe("confirmed");
  });

  it("returns blocked (never confirmed) when deletion stays blocked past timeout", async () => {
    vi.useFakeTimers();
    setupMockIdb((req) => req.onblocked?.());
    const pending = deleteVitalPulseDatabase(1200);
    await vi.advanceTimersByTimeAsync(1250);
    const res = await pending;
    expect(res.status).toBe("blocked");
    expect(res.detailFr).toContain("bloquée");
  });

  it("returns confirmed when onblocked resolves cleanly via onsuccess after connections close", async () => {
    setupMockIdb((req) => {
      req.onblocked?.();
      setTimeout(() => req.onsuccess?.(), 15);
    });
    const res = await deleteVitalPulseDatabase(500);
    expect(res.status).toBe("confirmed");
  });

  it("returns error when deleteDatabase fails with onerror", async () => {
    setupMockIdb((req) => {
      req.error = { message: "Verrou disque" };
      req.onerror?.();
    });
    const res = await deleteVitalPulseDatabase(500);
    expect(res.status).toBe("error");
    expect(res.detailFr).toContain("Verrou disque");
  });

  it("returns blocked when neither onsuccess nor onerror fires before timeout", async () => {
    vi.useFakeTimers();
    setupMockIdb(() => {
      // Simulate silent hang
    });
    const pending = deleteVitalPulseDatabase(1000);
    await vi.advanceTimersByTimeAsync(1050);
    const res = await pending;
    expect(res.status).toBe("blocked");
  });
});

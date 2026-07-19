import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSessionMachine } from "@/hooks/useSessionMachine";
import StillPointApp from "@/components/StillPointApp";
import {
  SESSION_RECORD_PREFIX,
  SESSION_TOMBSTONE_BATCH_PREFIX,
  SESSION_TOMBSTONE_PREFIX,
  STORAGE_KEYS,
  STORAGE_VERSION,
  commitClosure,
  deleteSessions,
  loadActiveSession,
  loadClosureDraft,
  loadSessions,
  loadStorageSnapshot,
  saveActiveSession,
  saveClosureDraft,
  saveContinuity,
  saveSessions,
} from "@/lib/storage";
import type { StoredProjectContinuity } from "@/types";
import {
  makeClosureActive,
  makeSession,
  makeSetup,
} from "./fixtures";

const put = (key: string, version: number, data: unknown) =>
  window.localStorage.setItem(key, JSON.stringify({ version, data }));

const continuity: StoredProjectContinuity = {
  projectId: "proj-thesis",
  projectName: "The Thesis",
  projectType: "Writing",
  priority: "Important",
  nextPhysicalAction: "Reread the final paragraph",
  updatedAt: 3_000_000,
};

beforeEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

function BootProbe() {
  const { state } = useSessionMachine();
  return (
    <p>{state.booted ? `booted:${state.storageStatus.sessions}` : "waiting"}</p>
  );
}

function SessionCountProbe() {
  const { state } = useSessionMachine();
  return <p>{state.booted ? `sessions:${state.sessions.length}` : "waiting"}</p>;
}

function DeleteProbe({ id }: { id: string }) {
  const { state, deleteSession } = useSessionMachine();
  return (
    <div>
      <p>{state.booted ? `sessions:${state.sessions.length}` : "waiting"}</p>
      <p>{state.deletionPersistenceError ?? "delete-ready"}</p>
      <button type="button" onClick={() => deleteSession(id)}>
        Delete session
      </button>
    </div>
  );
}

describe("future-version protection", () => {
  it("distinguishes every BOOT read state", () => {
    expect(loadStorageSnapshot().sessions.status).toBe("absent");

    window.localStorage.setItem(STORAGE_KEYS.sessions, "{not json");
    expect(loadStorageSnapshot().sessions.status).toBe("malformed");

    put(STORAGE_KEYS.sessions, STORAGE_VERSION, [makeSession()]);
    expect(loadStorageSnapshot().sessions.status).toBe("valid");

    put(STORAGE_KEYS.sessions, STORAGE_VERSION + 1, [makeSession()]);
    expect(loadStorageSnapshot().sessions.status).toBe("unsupported-future");
  });

  it("boots default state without changing one byte of a future envelope", async () => {
    const raw = JSON.stringify({
      version: STORAGE_VERSION + 1,
      data: [{ future: true, fieldUnknownToV4: "preserve exactly" }],
    });
    window.localStorage.setItem(STORAGE_KEYS.sessions, raw);

    render(<BootProbe />);

    expect(await screen.findByText("booted:unsupported-future")).toBeTruthy();
    await waitFor(() =>
      expect(window.localStorage.getItem(STORAGE_KEYS.sessions)).toBe(raw),
    );
  });

  it("reports a future per-session record at BOOT and leaves its bytes untouched", async () => {
    const key = `${SESSION_RECORD_PREFIX}${encodeURIComponent("future-session")}`;
    const raw = JSON.stringify({
      version: STORAGE_VERSION + 1,
      data: { futureSession: true, fieldUnknownToV4: "preserve exactly" },
    });
    window.localStorage.setItem(key, raw);

    render(<BootProbe />);

    expect(await screen.findByText("booted:unsupported-future")).toBeTruthy();
    expect(loadStorageSnapshot().sessions.status).toBe("unsupported-future");
    expect(window.localStorage.getItem(key)).toBe(raw);
  });

  it("refuses an explicit write over a future envelope", () => {
    const raw = JSON.stringify({
      version: STORAGE_VERSION + 1,
      data: { futureActive: true },
    });
    window.localStorage.setItem(STORAGE_KEYS.active, raw);

    expect(loadStorageSnapshot().active.status).toBe("unsupported-future");
    expect(saveActiveSession(makeClosureActive()).ok).toBe(false);
    expect(window.localStorage.getItem(STORAGE_KEYS.active)).toBe(raw);
  });

  it("quarantines structurally malformed bytes before replacing them", () => {
    const malformedRaw = JSON.stringify({
      version: STORAGE_VERSION,
      data: { projectName: "recoverable fragment" },
    });
    window.localStorage.setItem(STORAGE_KEYS.continuity, malformedRaw);

    expect(loadStorageSnapshot().continuity.status).toBe("malformed");
    expect(saveContinuity(continuity).ok).toBe(true);

    const recovered = Array.from(
      { length: window.localStorage.length },
      (_, index) => window.localStorage.key(index),
    )
      .filter((key): key is string => key?.startsWith("stillpoint.recovery.") ?? false)
      .map((key) => window.localStorage.getItem(key));
    expect(recovered).toContain(malformedRaw);
  });
});

describe("closure durability", () => {
  it("does not show the seal until a failed quota write is retried successfully", async () => {
    const active = makeClosureActive({ sessionId: "block-ui-retry" });
    saveActiveSession(active);
    saveClosureDraft({
      sessionKey: active.chamberEnteredAt!,
      step: 9,
      outputProduced: "412 rough words",
      decisionsMade: "",
      completionStatus: "Complete",
      actualMinutes: "25",
      attentionQuality: 4,
      energyAfter: 3,
      clarityAfter: 4,
      whatRemainsOpen: "",
      nextPhysicalAction: "Reread the final paragraph",
      storedWhere: "",
      carried: [],
    });

    const realSetItem = window.localStorage.setItem.bind(window.localStorage);
    vi.spyOn(window.localStorage, "setItem").mockImplementation((key, value) => {
      if (key.startsWith(SESSION_RECORD_PREFIX)) {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      }
      realSetItem(key, value);
    });

    render(<StillPointApp />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Close This Block" }),
    );

    expect(
      await screen.findByText(/This block is still open because/),
    ).toBeTruthy();
    expect(screen.queryByText("This block is sealed.")).toBeNull();
    expect(loadActiveSession()).toEqual(active);
    expect(loadClosureDraft()).not.toBeNull();

    vi.restoreAllMocks();
    fireEvent.click(screen.getByRole("button", { name: "Close This Block" }));

    expect(await screen.findByText("This block is sealed.")).toBeTruthy();
    expect(
      loadSessions().filter((item) => item.id === active.sessionId),
    ).toHaveLength(1);
  });

  it("keeps active state and the closure draft when continuity cannot be written", () => {
    const active = makeClosureActive({ sessionId: "block-stable-id" });
    const draft = {
      sessionKey: active.chamberEnteredAt!,
      step: 9,
      outputProduced: "412 rough words",
      decisionsMade: "",
      completionStatus: "Complete" as const,
      actualMinutes: "25",
      attentionQuality: 4,
      energyAfter: 3,
      clarityAfter: 4,
      whatRemainsOpen: "",
      nextPhysicalAction: "Reread the final paragraph",
      storedWhere: "",
      carried: [],
    };
    const session = makeSession({ id: "block-stable-id" });
    saveActiveSession(active);
    saveClosureDraft(draft);

    const realSetItem = window.localStorage.setItem.bind(window.localStorage);
    vi.spyOn(window.localStorage, "setItem").mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.continuity) {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      }
      realSetItem(key, value);
    });

    const failed = commitClosure({ session, continuity });
    expect(failed.ok).toBe(false);
    expect(loadSessions()).toEqual([]);
    expect(loadActiveSession()).toEqual(active);
    expect(loadClosureDraft()).toEqual(draft);

    vi.restoreAllMocks();
    const retried = commitClosure({ session, continuity });
    expect(retried.ok).toBe(true);
    expect(
      loadSessions().filter((item) => item.id === session.id),
    ).toHaveLength(1);
    expect(loadActiveSession()).toBeNull();
    expect(loadClosureDraft()).toBeNull();
  });

  it("reports storage-disabled failure without destroying recoverable bytes", () => {
    const active = makeClosureActive({ sessionId: "block-disabled" });
    const session = makeSession({ id: "block-disabled" });
    saveActiveSession(active);
    const activeRaw = window.localStorage.getItem(STORAGE_KEYS.active);

    vi.spyOn(window.localStorage, "getItem").mockImplementation(() => {
      throw new DOMException("Storage disabled", "SecurityError");
    });

    expect(commitClosure({ session, continuity }).ok).toBe(false);
    vi.restoreAllMocks();
    expect(window.localStorage.getItem(STORAGE_KEYS.active)).toBe(activeRaw);
  });
});

describe("cross-tab session records", () => {
  it("refreshes an open tab when another tab publishes a storage event", async () => {
    render(<SessionCountProbe />);
    expect(await screen.findByText("sessions:0")).toBeTruthy();

    const fromOtherTab = makeSession({ id: "session-storage-event" });
    saveSessions([fromOtherTab]);
    const echoedWrite = vi.spyOn(window.localStorage, "setItem");
    fireEvent(
      window,
      new StorageEvent("storage", {
        key: `${SESSION_RECORD_PREFIX}${encodeURIComponent(fromOtherTab.id)}`,
      }),
    );

    expect(await screen.findByText("sessions:1")).toBeTruthy();
    expect(echoedWrite).not.toHaveBeenCalled();
  });

  it("preserves completions written from two stale tab snapshots", () => {
    const fromTabA = makeSession({ id: "session-tab-a" });
    const fromTabB = makeSession({
      id: "session-tab-b",
      setup: makeSetup({ projectId: "project-b", projectName: "Project B" }),
    });

    expect(saveSessions([fromTabA]).ok).toBe(true);
    expect(saveSessions([fromTabB]).ok).toBe(true);

    expect(loadSessions().map((session) => session.id).sort()).toEqual([
      "session-tab-a",
      "session-tab-b",
    ]);
  });

  it("lets tombstones defeat a stale tab that tries to rewrite a deletion", () => {
    const deleted = makeSession({ id: "session-deleted" });
    const kept = makeSession({ id: "session-kept" });
    saveSessions([deleted, kept]);

    expect(deleteSessions([deleted.id]).ok).toBe(true);
    // Another tab still has both records in memory and persists its stale view.
    saveSessions([deleted, kept]);

    expect(loadSessions().map((session) => session.id)).toEqual([kept.id]);
  });

  it("keeps a session visible when its delete tombstone hits quota, then retries", async () => {
    const session = makeSession({ id: "session-delete-retry" });
    saveSessions([session]);

    const realSetItem = window.localStorage.setItem.bind(window.localStorage);
    vi.spyOn(window.localStorage, "setItem").mockImplementation((key, value) => {
      if (key.startsWith(SESSION_TOMBSTONE_PREFIX)) {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      }
      realSetItem(key, value);
    });

    render(<DeleteProbe id={session.id} />);
    expect(await screen.findByText("sessions:1")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Delete session" }));

    expect(await screen.findByText(/Nothing was deleted because/)).toBeTruthy();
    expect(screen.getByText("sessions:1")).toBeTruthy();
    expect(loadSessions().map((item) => item.id)).toEqual([session.id]);

    vi.restoreAllMocks();
    fireEvent.click(screen.getByRole("button", { name: "Delete session" }));

    await waitFor(() => expect(screen.getByText("sessions:0")).toBeTruthy());
    expect(loadSessions()).toEqual([]);
  });

  it("keeps a multi-session deletion atomic when its batch tombstone hits quota", () => {
    const first = makeSession({ id: "session-batch-first" });
    const second = makeSession({
      id: "session-batch-second",
      setup: makeSetup({ projectId: "project-batch", projectName: "Batch" }),
    });
    saveSessions([first, second]);

    const realSetItem = window.localStorage.setItem.bind(window.localStorage);
    vi.spyOn(window.localStorage, "setItem").mockImplementation((key, value) => {
      if (key.startsWith(SESSION_TOMBSTONE_BATCH_PREFIX)) {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      }
      realSetItem(key, value);
    });

    expect(deleteSessions([first.id, second.id]).ok).toBe(false);
    expect(loadSessions().map((session) => session.id).sort()).toEqual([
      first.id,
      second.id,
    ]);
  });
});

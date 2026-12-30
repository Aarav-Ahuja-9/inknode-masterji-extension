import type {
  BridgeMessage,
  BridgeResponse,
  ImportBatchResponse,
  MasterjiAssignmentPayload,
  MeResponse,
  PublishedPost,
  QueuedSubmissionItem,
  SyncedAssignment,
} from "./types";

const RETRY_DELAYS_MS = [200, 500, 1000];
const MESSAGE_TIMEOUT_MS = 12_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isServiceWorkerWakeupError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("could not establish connection") ||
    lower.includes("receiving end does not exist") ||
    lower.includes("message port closed")
  );
}

function sendOnce<T>(msg: BridgeMessage): Promise<BridgeResponse<T>> {
  return new Promise((resolve) => {
    if (typeof chrome === "undefined" || !chrome.runtime?.id) {
      resolve({
        ok: false,
        status: 0,
        retryable: false,
        error: "Extension was reloaded. Refresh this tab to reconnect.",
      });
      return;
    }

    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({
        ok: false,
        status: 0,
        retryable: true,
        error: "Extension request timed out after 12s. Please retry.",
      });
    }, MESSAGE_TIMEOUT_MS);

    try {
      chrome.runtime.sendMessage(msg, (response: BridgeResponse<T> | undefined) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);

        if (chrome.runtime.lastError) {
          const errMsg = chrome.runtime.lastError.message ?? "Extension messaging error";
          resolve({
            ok: false,
            status: 0,
            retryable: isServiceWorkerWakeupError(errMsg),
            error: errMsg,
          });
          return;
        }
        resolve(
          response ?? {
            ok: false,
            status: 0,
            retryable: true,
            error: "No response from background service worker",
          },
        );
      });
    } catch (err) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const errMsg =
        err instanceof Error
          ? err.message
          : "Extension context invalidated. Refresh this tab.";
      resolve({
        ok: false,
        status: 0,
        retryable: isServiceWorkerWakeupError(errMsg),
        error: errMsg,
      });
    }
  });
}

/**
 * Resilient chrome.runtime.sendMessage wrapper with MV3 service worker wake-up
 * retries (200ms -> 500ms -> 1000ms) and a 12s timeout guard.
 */
export async function sendMessageSafe<T>(
  msg: BridgeMessage,
  retries = 3,
): Promise<BridgeResponse<T>> {
  let lastResult: BridgeResponse<T> = {
    ok: false,
    status: 0,
    retryable: false,
    error: "Unknown messaging error",
  };

  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await sendOnce<T>(msg);
    if (res.ok || !res.error || !isServiceWorkerWakeupError(res.error) || attempt === retries) {
      return res;
    }
    lastResult = res;
    const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
    await sleep(delay);
  }

  return lastResult;
}

export const bridgeApi = {
  getMe: () => sendMessageSafe<MeResponse>({ type: "API_REQUEST", path: "/api/ext/me" }),

  getSyncState: () =>
    sendMessageSafe<{ assignments: SyncedAssignment[] }>({
      type: "API_REQUEST",
      path: "/api/ext/sync-state",
    }),

  importBatch: (assignments: MasterjiAssignmentPayload[]) =>
    sendMessageSafe<ImportBatchResponse>({
      type: "API_REQUEST",
      path: "/api/ext/import-batch",
      method: "POST",
      body: { assignments },
    }),

  getPublishedPosts: () =>
    sendMessageSafe<{ posts: PublishedPost[] }>({
      type: "API_REQUEST",
      path: "/api/ext/posts",
    }),

  getQueue: () =>
    sendMessageSafe<{ items: QueuedSubmissionItem[] }>({
      type: "API_REQUEST",
      path: "/api/ext/queue",
    }),

  queueSubmission: (payload: {
    inknodePostId: string;
    postTitle: string;
    postUrl: string;
    masterjiAssignmentId?: string | null;
  }) =>
    sendMessageSafe<{ item: QueuedSubmissionItem }>({
      type: "API_REQUEST",
      path: "/api/ext/queue",
      method: "POST",
      body: payload,
    }),

  consumeQueueItem: (
    id: string,
    payload: { status?: "FILLED" | "SUBMITTED"; masterjiAssignmentId?: string | null } = {},
  ) =>
    sendMessageSafe<{ item: QueuedSubmissionItem }>({
      type: "API_REQUEST",
      path: `/api/ext/queue/${encodeURIComponent(id)}/consume`,
      method: "PATCH",
      body: payload,
    }),

  getSettings: () => sendMessageSafe<{ backendUrl: string }>({ type: "GET_SETTINGS" }),

  saveSettings: (backendUrl: string) =>
    sendMessageSafe<{ backendUrl: string }>({ type: "SAVE_SETTINGS", backendUrl }),

  openTab: (url: string) => sendMessageSafe<void>({ type: "OPEN_TAB", url }),

  switchAccount: () => sendMessageSafe<void>({ type: "SWITCH_ACCOUNT" }),
};

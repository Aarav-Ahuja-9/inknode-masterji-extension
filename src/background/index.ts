import {
  getBackendUrl,
  INKNODE_APP_URL,
  INKNODE_CUSTOM_DOMAIN,
  INKNODE_SIGN_IN_URL,
  setBackendUrl,
} from "../config";
import type { BridgeMessage, BridgeResponse, MeResponse } from "../types";

const SESSION_COOKIE_URLS = [
  INKNODE_APP_URL,
  INKNODE_CUSTOM_DOMAIN,
  "http://localhost:5173",
  "http://localhost",
];
const MATCHING_DOMAINS = ["write-inknode.vercel.app", "inknode.online", "localhost"];
const STORAGE_KEY_AUTH_USER = "inknodeAuthUser";
const REQUEST_TIMEOUT_MS = 10000;

let authBroadcastChannel: BroadcastChannel | null = null;
try {
  if (typeof BroadcastChannel !== "undefined") {
    authBroadcastChannel = new BroadcastChannel("inknode-auth");
  }
} catch {
  authBroadcastChannel = null;
}

let authSyncInFlight = false;

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function isMatchingInkNodeDomain(domain: string): boolean {
  const clean = domain.replace(/^\./, "").toLowerCase();
  return MATCHING_DOMAINS.some((d) => clean === d || clean.endsWith(`.${d}`));
}

async function getInkNodeSessionCookie(): Promise<string | null> {
  try {
    const allCookies = await chrome.cookies.getAll({});
    const candidates = allCookies.filter(
      (c) =>
        Boolean(c.value) &&
        c.name.toLowerCase().includes("better-auth.session_token") &&
        isMatchingInkNodeDomain(c.domain),
    );

    if (candidates.length === 0) return null;

    const preferredHost = getHostname(INKNODE_APP_URL);
    candidates.sort((a, b) => {
      const aDomain = a.domain.replace(/^\./, "").toLowerCase();
      const bDomain = b.domain.replace(/^\./, "").toLowerCase();
      const aPreferred = aDomain === preferredHost ? 1 : 0;
      const bPreferred = bDomain === preferredHost ? 1 : 0;
      if (aPreferred !== bPreferred) return bPreferred - aPreferred;
      return (b.expirationDate ?? 0) - (a.expirationDate ?? 0);
    });

    return decodeURIComponent(candidates[0].value);
  } catch {
    // Fallback origin-scoped check
    for (const url of SESSION_COOKIE_URLS) {
      try {
        const cookies = await chrome.cookies.getAll({ url });
        const match = cookies.find(
          (c) => c.value && c.name.toLowerCase().includes("better-auth.session_token"),
        );
        if (match) return decodeURIComponent(match.value);
      } catch {
        // Ignore individual origin errors
      }
    }
    return null;
  }
}

async function broadcastAuthChanged(
  authenticated: boolean,
  user?: MeResponse | null,
): Promise<void> {
  const payload = {
    type: "INKNODE_AUTH_CHANGED",
    authenticated,
    ...(authenticated && user ? { user } : {}),
  };

  // Broadcast across extension contexts via BroadcastChannel
  try {
    authBroadcastChannel?.postMessage({
      type: "AUTH_STATE_CHANGED",
      authenticated,
      ...(authenticated && user ? { user } : {}),
    });
  } catch {
    // Ignore closed channel
  }

  // Notify popup / extension pages (ignore if none open)
  try {
    void chrome.runtime.sendMessage(payload).catch(() => {});
  } catch {
    // No active listeners
  }

  // Notify open MasterJi tabs
  try {
    const tabs = await chrome.tabs.query({
      url: ["https://masterji.co/*", "https://*.masterji.co/*"],
    });
    for (const tab of tabs) {
      if (typeof tab.id === "number") {
        void chrome.tabs.sendMessage(tab.id, payload).catch(() => {});
      }
    }
  } catch {
    // Ignore tab query errors
  }
}

async function saveCachedAuthUser(data: MeResponse | null): Promise<void> {
  return new Promise((resolve) => {
    if (data) {
      chrome.storage.local.set({ [STORAGE_KEY_AUTH_USER]: data }, () => resolve());
    } else {
      chrome.storage.local.remove([STORAGE_KEY_AUTH_USER], () => resolve());
    }
  });
}

function isRetryableStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function performApiRequest(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<BridgeResponse> {
  const bridgeUrl = await getBackendUrl();
  const token = await getInkNodeSessionCookie();

  if (!token && path === "/api/ext/me") {
    await saveCachedAuthUser(null);
    return {
      ok: false,
      status: 401,
      retryable: false,
      error: "No InkNode session cookie found. Sign in on InkNode first.",
    };
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  // Up to 2 attempts (1 automatic retry with ~500ms jitter on cold-start 502/503/504/network error)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${bridgeUrl}${path}`, {
        method,
        headers,
        credentials: "include",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (attempt === 0 && isRetryableStatus(res.status)) {
          await sleep(500 + Math.floor(Math.random() * 200));
          continue;
        }

        if (path === "/api/ext/me" && res.status === 401) {
          await saveCachedAuthUser(null);
        }

        let friendlyError =
          (data && typeof data === "object" && "message" in data
            ? String((data as { message?: unknown }).message)
            : null) ??
          (data && typeof data === "object" && "error" in data
            ? String((data as { error?: unknown }).error)
            : `Request failed with status ${res.status}`);

        if (res.status === 429) {
          const retryAfter = res.headers.get("retry-after");
          friendlyError = retryAfter
            ? `Too many requests — please retry in ${retryAfter}s.`
            : "Too many requests — please wait a moment and retry.";
        } else if (isRetryableStatus(res.status)) {
          friendlyError = "Server is temporarily busy — please retry in a moment.";
        } else if (res.status === 401 && path !== "/api/ext/me") {
          friendlyError = "Session expired — sign in again on InkNode to sync.";
        }

        return {
          ok: false,
          status: res.status,
          data,
          retryable: isRetryableStatus(res.status) || res.status === 429,
          error: friendlyError,
        };
      }

      if (path === "/api/ext/me" && data) {
        await saveCachedAuthUser(data as MeResponse);
      }

      return {
        ok: true,
        status: res.status,
        data,
      };
    } catch (err) {
      if (attempt === 0) {
        await sleep(500 + Math.floor(Math.random() * 200));
        continue;
      }

      const isTimeout =
        err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
      return {
        ok: false,
        status: 0,
        retryable: true,
        error: isTimeout
          ? `Server timed out after ${REQUEST_TIMEOUT_MS / 1000}s`
          : err instanceof Error
            ? err.message
            : "Network error reaching InkNode server",
      };
    }
  }

  return {
    ok: false,
    status: 0,
    retryable: true,
    error: "InkNode server unreachable. Please retry.",
  };
}

async function handleSessionCookieChange(removed: boolean): Promise<void> {
  if (authSyncInFlight) return;
  authSyncInFlight = true;

  try {
    const token = await getInkNodeSessionCookie();
    if (removed && !token) {
      await saveCachedAuthUser(null);
      await broadcastAuthChanged(false);
      return;
    }

    if (!token) {
      await saveCachedAuthUser(null);
      await broadcastAuthChanged(false);
      return;
    }

    const meRes = await performApiRequest("/api/ext/me");
    if (meRes.ok && meRes.data) {
      await saveCachedAuthUser(meRes.data as MeResponse);
      await broadcastAuthChanged(true, meRes.data as MeResponse);
    } else if (meRes.status === 401) {
      await saveCachedAuthUser(null);
      await broadcastAuthChanged(false);
    }
  } finally {
    authSyncInFlight = false;
  }
}

chrome.cookies.onChanged.addListener((changeInfo) => {
  const { cookie, removed } = changeInfo;
  if (!cookie.name.toLowerCase().includes("better-auth.session_token")) return;
  if (!isMatchingInkNodeDomain(cookie.domain)) return;

  void handleSessionCookieChange(removed);
});

chrome.runtime.onMessage.addListener(
  (message: BridgeMessage, _sender, sendResponse: (res: BridgeResponse) => void) => {
    (async () => {
      try {
        if (message.type === "API_REQUEST") {
          const result = await performApiRequest(message.path, message.method, message.body);
          sendResponse(result);
          return;
        }

        if (message.type === "GET_SETTINGS") {
          const backendUrl = await getBackendUrl();
          sendResponse({ ok: true, status: 200, data: { backendUrl } });
          return;
        }

        if (message.type === "SAVE_SETTINGS") {
          const backendUrl = await setBackendUrl(message.backendUrl);
          sendResponse({ ok: true, status: 200, data: { backendUrl } });
          return;
        }

        if (message.type === "OPEN_TAB") {
          await chrome.tabs.create({ url: message.url });
          sendResponse({ ok: true, status: 200 });
          return;
        }

        if (message.type === "SWITCH_ACCOUNT") {
          try {
            await fetch(`${INKNODE_APP_URL}/api/auth/sign-out`, {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: "{}",
              signal: AbortSignal.timeout(5000),
            });
          } catch {
            // Continue clearing cookies even if sign-out request fails
          }

          for (const url of SESSION_COOKIE_URLS) {
            try {
              const cookies = await chrome.cookies.getAll({ url });
              for (const cookie of cookies) {
                if (cookie.name.toLowerCase().includes("session_token")) {
                  await chrome.cookies.remove({ url, name: cookie.name });
                }
              }
            } catch {
              // Ignore per-origin permission errors
            }
          }

          await saveCachedAuthUser(null);
          await broadcastAuthChanged(false);
          await chrome.tabs.create({ url: INKNODE_SIGN_IN_URL });
          sendResponse({ ok: true, status: 200 });
          return;
        }

        sendResponse({ ok: false, status: 400, error: "Unknown message type" });
      } catch (err) {
        sendResponse({
          ok: false,
          status: 0,
          error: err instanceof Error ? err.message : "Unexpected extension error",
        });
      }
    })();

    return true;
  },
);

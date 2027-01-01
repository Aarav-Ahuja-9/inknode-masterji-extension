import { bridgeApi } from "../api";

/**
 * InkNode Page Bridge (write-inknode.vercel.app/* & inknode.online/*)
 * Injects a "Queue for Masterji" button inside InkNode's Publish confirmation modal/bar
 * so publishing a post immediately queues its live URL in QueuedSubmission on Neon.
 */

const BUTTON_HOST_ATTR = "data-inknode-queue-host";

function extractPostInfo(container: Element): {
  inknodePostId: string;
  postTitle: string;
  postUrl: string;
} {
  // Try finding a live published URL link inside the modal/bar
  const link = container.querySelector<HTMLAnchorElement>(
    'a[href*="/blog/"], a[href*="/@"], a[href*="inknode.online"], a[href*="write-inknode.vercel.app"]',
  );
  const postUrl = link?.href || window.location.href;

  // Try extracting post ID from editor URL (/write/:id or /editor/:id) or query string
  const urlMatch = window.location.pathname.match(/\/(?:write|editor)\/([^/?#]+)/);
  const slugMatch = postUrl.match(/\/([^/?#]+)\/?$/);
  const inknodePostId = urlMatch?.[1] || slugMatch?.[1] || `post-${Date.now()}`;

  // Try finding post title from heading or input or document.title
  const titleEl =
    document.querySelector<HTMLInputElement>('input[placeholder*="Title" i], textarea[placeholder*="Title" i]') ||
    container.querySelector<HTMLElement>("h1, h2, h3") ||
    document.querySelector<HTMLElement>("h1");

  const rawTitle =
    titleEl instanceof HTMLInputElement || titleEl instanceof HTMLTextAreaElement
      ? titleEl.value
      : titleEl?.textContent;

  const postTitle =
    (rawTitle || document.title.replace(/\s*[|–—-]\s*InkNode.*$/i, "")).trim() || "Published InkNode Post";

  return { inknodePostId, postTitle, postUrl };
}

function createQueueButtonHost(container: Element): HTMLElement {
  const host = document.createElement("div");
  host.setAttribute(BUTTON_HOST_ATTR, "true");
  host.style.display = "inline-flex";
  host.style.marginLeft = "8px";
  host.style.verticalAlign = "middle";

  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    button {
      all: unset;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 12px;
      border-radius: 8px;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 12px;
      font-weight: 600;
      color: #ffffff;
      background: linear-gradient(135deg, #ea580c, #c2410c);
      border: 1px solid rgba(255, 255, 255, 0.14);
      cursor: pointer;
      transition: transform 0.12s ease, opacity 0.15s ease, background 0.15s ease;
      box-shadow: 0 2px 10px rgba(234, 88, 12, 0.35);
      white-space: nowrap;
    }
    button:hover:not(:disabled) {
      filter: brightness(1.08);
      transform: translateY(-1px);
    }
    button:disabled {
      opacity: 0.7;
      cursor: default;
    }
    button.queued {
      background: linear-gradient(135deg, #059669, #10b981);
      box-shadow: 0 2px 10px rgba(16, 185, 129, 0.35);
    }
    button.error {
      background: #7f1d1d;
      border-color: #ef4444;
    }
  `;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "✦ Queue for Masterji";

  btn.addEventListener("click", async (e) => {
    e.preventDefault();
    e.stopPropagation();

    btn.disabled = true;
    btn.className = "";
    btn.textContent = "Queuing...";

    const info = extractPostInfo(container);
    const res = await bridgeApi.queueSubmission({
      inknodePostId: info.inknodePostId,
      postTitle: info.postTitle,
      postUrl: info.postUrl,
    });

    if (res.ok) {
      btn.className = "queued";
      btn.textContent = "Queued for Masterji ✓";
    } else {
      btn.disabled = false;
      btn.className = "error";
      btn.textContent = res.status === 401 ? "Sign in via Extension" : "Queue failed — Retry";
    }
  });

  shadow.appendChild(style);
  shadow.appendChild(btn);
  return host;
}

function findPublishContainers(): Element[] {
  const results: Element[] = [];
  const dialogs = document.querySelectorAll('[role="dialog"], [data-publish-modal], .publish-bar, .toast');

  for (const el of dialogs) {
    const text = (el.textContent || "").toLowerCase();
    if (
      text.includes("published") ||
      text.includes("publish") ||
      text.includes("post is live") ||
      text.includes("copy link")
    ) {
      results.push(el);
    }
  }

  return results;
}

function scanAndInject() {
  const containers = findPublishContainers();
  for (const container of containers) {
    if (container.querySelector(`[${BUTTON_HOST_ATTR}]`)) continue;

    // Prefer inserting inside the action footer or right next to primary buttons
    const actionTarget =
      container.querySelector('footer, [class*="footer" i], [class*="actions" i]') || container;

    const host = createQueueButtonHost(container);
    actionTarget.appendChild(host);
  }
}

const observer = new MutationObserver(() => {
  scanAndInject();
});

observer.observe(document.documentElement, {
  childList: true,
  subtree: true,
});

scanAndInject();

const EXTENSION_VERSION = "1.0.3";

function getGlobalWindow(): Window & {
  __INKNODE_EXTENSION__?: { installed: boolean; connected: boolean; version: string };
  __INKNODE_EXTENSION_MASTERJI__?: boolean;
} {
  return window as Window & {
    __INKNODE_EXTENSION__?: { installed: boolean; connected: boolean; version: string };
    __INKNODE_EXTENSION_MASTERJI__?: boolean;
  };
}

function publishExtensionStatus(connected: boolean): void {
  const status = {
    installed: true,
    connected,
    version: EXTENSION_VERSION,
  };
  try {
    getGlobalWindow().__INKNODE_EXTENSION__ = status;
    getGlobalWindow().__INKNODE_EXTENSION_MASTERJI__ = connected;
  } catch {
  }
  try {
    document.documentElement.dataset.inknodeExtension = connected ? "connected" : "installed";
  } catch {
  }
  try {
    if (connected) {
      localStorage.setItem("inknode_masterji_enabled", "true");
    } else {
      localStorage.removeItem("inknode_masterji_enabled");
    }
  } catch {
  }
  try {
    window.dispatchEvent(
      new CustomEvent("inknode:masterji-synced", {
        detail: { installed: true, connected, version: EXTENSION_VERSION },
      }),
    );
  } catch {
  }
  try {
    window.postMessage(
      {
        type: "INKNODE_EXTENSION_PONG",
        installed: true,
        connected,
        version: EXTENSION_VERSION,
      },
      "*",
    );
  } catch {
  }
}

async function resolveExtensionConnected(): Promise<boolean> {
  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      const stored = await chrome.storage.local.get(["inknodeAuthUser"]);
      if (stored?.inknodeAuthUser) {
        return true;
      }
    }
  } catch {
  }
  try {
    const meRes = await bridgeApi.getMe();
    return Boolean(meRes.ok && meRes.data?.user?.id);
  } catch {
    return false;
  }
}

async function syncExtensionHandshake(): Promise<void> {
  const connected = await resolveExtensionConnected();
  publishExtensionStatus(connected);
}

window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  const payload = event.data as { type?: string } | null;
  if (payload?.type === "INKNODE_PING_EXTENSION") {
    void syncExtensionHandshake();
  }
});

void syncExtensionHandshake();

if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.inknodeAuthUser || changes.syncedDrafts || changes.queuedLinks) {
      void syncExtensionHandshake();
    }
  });
}

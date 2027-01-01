import { useEffect, useState } from "react";
import { bridgeApi } from "../api";
import { INKNODE_APP_URL, INKNODE_SIGN_IN_URL } from "../config";
import type { MeResponse, QueuedSubmissionItem, SyncedAssignment } from "../types";

interface ActivityEntry {
  id: string;
  title: string;
  meta: string;
  url: string;
  kind: "queued" | "draft";
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);

  const [avatarFailed, setAvatarFailed] = useState(false);

  const loadData = async (isManual = false, silent = false) => {
    if (isManual) setRefreshing(true);
    else if (!silent) setLoading(true);
    setBridgeError(null);
    setNeedsSignIn(false);

    try {
      const meRes = await bridgeApi.getMe();
      if (!meRes.ok || !meRes.data) {
        setMe(null);
        setActivity([]);
        if (meRes.status === 401) {
          setNeedsSignIn(true);
        } else {
          setBridgeError(
            meRes.error || "Could not reach server. Check settings below.",
          );
        }
        return;
      }

      setMe(meRes.data);

      const [queueRes, syncRes] = await Promise.all([
        bridgeApi.getQueue(),
        bridgeApi.getSyncState(),
      ]);

      const entries: ActivityEntry[] = [];
      const queuedList: QueuedSubmissionItem[] =
        queueRes.ok && Array.isArray(queueRes.data?.items) ? queueRes.data.items : [];
      const syncedList: SyncedAssignment[] =
        syncRes.ok && Array.isArray(syncRes.data?.assignments)
          ? syncRes.data.assignments
          : [];

      for (const item of queuedList) {
        entries.push({
          id: `q-${item.id}`,
          title: item.postTitle,
          meta: "Queued for MasterJi",
          url: item.postUrl,
          kind: "queued",
        });
      }

      for (const draft of syncedList) {
        if (entries.length >= 2) break;
        entries.push({
          id: `d-${draft.masterjiAssignmentId}`,
          title: draft.title,
          meta: draft.status === "SUBMITTED" ? "Submitted" : draft.cohort || "Draft synced",
          url: draft.draftUrl,
          kind: "draft",
        });
      }

      setActivity(entries.slice(0, 2));
    } catch (err) {
      setMe(null);
      setActivity([]);
      setBridgeError(err instanceof Error ? err.message : "Could not reach server.");
    } finally {
      setLoading(false);
      if (isManual) {
        window.setTimeout(() => setRefreshing(false), 380);
      }
    }
  };

  useEffect(() => {
    // 1. Hydrate cached auth state immediately to avoid login flash
    chrome.storage.local.get(["inknodeAuthUser"], (result) => {
      const cached = result.inknodeAuthUser as MeResponse | undefined;
      if (cached?.user?.email) {
        setMe(cached);
        setLoading(false);
        void loadData(false, true);
      } else {
        void loadData(false, false);
      }
    });

    // 2. React instantaneously when background detects login/logout cookie changes
    const handleMessage = (message: {
      type?: string;
      authenticated?: boolean;
      user?: MeResponse;
    }) => {
      if (message?.type !== "INKNODE_AUTH_CHANGED") return;
      if (message.authenticated) {
        if (message.user) {
          setMe(message.user);
          setNeedsSignIn(false);
          setBridgeError(null);
          setLoading(false);
        }
        void loadData(false, true);
      } else {
        setMe(null);
        setActivity([]);
        setNeedsSignIn(true);
        setLoading(false);
      }
    };

    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string,
    ) => {
      if (areaName !== "local" || !changes.inknodeAuthUser) return;
      const next = changes.inknodeAuthUser.newValue as MeResponse | undefined;
      if (next?.user?.email) {
        setMe(next);
        setNeedsSignIn(false);
        setBridgeError(null);
        setLoading(false);
      } else {
        setMe(null);
        setActivity([]);
        setNeedsSignIn(true);
      }
    };

    const handleFocus = () => {
      void loadData(false, true);
    };

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel("inknode-auth");
        channel.addEventListener("message", (event) => {
          const msg = event.data as {
            type?: string;
            authenticated?: boolean;
            user?: MeResponse;
          };
          if (msg?.type !== "AUTH_STATE_CHANGED") return;
          handleMessage({
            type: "INKNODE_AUTH_CHANGED",
            authenticated: msg.authenticated,
            user: msg.user,
          });
        });
      }
    } catch {
      channel = null;
    }

    chrome.runtime.onMessage.addListener(handleMessage);
    chrome.storage.onChanged.addListener(handleStorageChange);
    window.addEventListener("focus", handleFocus);

    return () => {
      chrome.runtime.onMessage.removeListener(handleMessage);
      chrome.storage.onChanged.removeListener(handleStorageChange);
      window.removeEventListener("focus", handleFocus);
      channel?.close();
    };
  }, []);

  const openUrl = (url: string) => {
    void bridgeApi.openTab(url);
  };

  const initial = (me?.user.name || me?.user.handle || me?.user.email || "A")
    .slice(0, 1)
    .toUpperCase();

  return (
    <div className="popup">
      {/* 1. Header Bar */}
      <header className="header">
        <div className="brand">
          <div className="logo" aria-hidden="true">
            <img
              src="/icons/icon48.png"
              alt="InkNode"
              width={30}
              height={30}
              style={{ width: "100%", height: "100%", display: "block", borderRadius: "9px" }}
            />
          </div>
          <div className="brand-text">
            <h1>InkNode</h1>
            <span className="brand-sub">× MasterJi</span>
            <span className="beta-badge">BETA</span>
          </div>
        </div>
        <button
          type="button"
          className={`icon-btn ${refreshing ? "spinning" : ""}`}
          onClick={() => void loadData(true)}
          title="Refresh"
          aria-label="Refresh"
        >
          ↻
        </button>
      </header>

      {/* Main Content */}
      {loading ? (
        <div className="card skeleton-card">
          <span className="skeleton-dot" />
          <span>Connecting to InkNode…</span>
        </div>
      ) : bridgeError ? (
        <section className="card error-banner">
          <div className="error-title">Server unreachable</div>
          <p className="error-desc">{bridgeError}</p>
          <button type="button" className="retry-btn" onClick={() => void loadData(true)}>
            Retry
          </button>
        </section>
      ) : me ? (
        <>
          {/* 2. Compact Account Strip */}
          <section className="card account-strip">
            <div className="avatar-wrap">
              {me.user.image && !avatarFailed ? (
                <img
                  src={me.user.image}
                  alt={initial}
                  className="avatar"
                  style={{ objectFit: "cover" }}
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <div className="avatar">{initial}</div>
              )}
              <span className="live-dot" title="Connected" />
            </div>
            <div className="account-info">
              <div className="account-name">
                {me.user.name || me.user.handle || "InkNode Author"}
              </div>
              <div className="account-email">{me.user.email}</div>
            </div>
            <div className="account-actions">
              <button
                type="button"
                className="ghost-pill"
                onClick={() => openUrl(INKNODE_APP_URL)}
                title="Open InkNode"
              >
                InkNode ↗
              </button>
              <button
                type="button"
                className="switch-btn"
                onClick={() => {
                  void bridgeApi.switchAccount().then(() => {
                    setMe(null);
                    setActivity([]);
                    setNeedsSignIn(true);
                  });
                }}
                title="Sign out and switch InkNode account"
              >
                Switch
              </button>
            </div>
          </section>

          {/* 3. Interactive Split Metric Bar */}
          <section className="card metric-bar">
            <button
              type="button"
              className="metric-cell"
              onClick={() => openUrl(`${INKNODE_APP_URL}/dashboard`)}
              title="Open InkNode Dashboard"
            >
              <div className="metric-top">
                <span className="metric-value">{me.syncedCount}</span>
                <span className="metric-arrow">↗</span>
              </div>
              <span className="metric-label">Synced Drafts</span>
            </button>

            <div className="metric-divider" />

            <button
              type="button"
              className={`metric-cell ${me.queuedCount > 0 ? "metric-amber" : ""}`}
              onClick={() => openUrl("https://masterji.co/blogs")}
              title="Open MasterJi Blogs"
            >
              <div className="metric-top">
                <span className="metric-value">{me.queuedCount}</span>
                {me.queuedCount > 0 && <span className="amber-dot" />}
              </div>
              <span className="metric-label">Queued Links</span>
            </button>
          </section>

          {/* Recent Activity Preview */}
          <section className="activity-section">
            <div className="section-label">Recent Activity</div>
            {activity.length > 0 ? (
              <div className="card activity-card">
                {activity.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`activity-row ${idx > 0 ? "with-divider" : ""}`}
                  >
                    <div className="activity-copy">
                      <div className="activity-title">{item.title}</div>
                      <div
                        className={`activity-meta ${item.kind === "queued" ? "is-queued" : ""}`}
                      >
                        {item.meta}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="open-pill"
                      onClick={() => openUrl(item.url)}
                    >
                      Open ↗
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="card activity-empty">
                Ready to sync from <span>masterji.co/blogs</span>
              </div>
            )}
          </section>
        </>
      ) : (
        <section className="card auth-card">
          <div className="auth-title">Connect your InkNode account</div>
          <p className="auth-desc">
            {needsSignIn
              ? "Sign in to sync MasterJi assignments and auto-fill published URLs."
              : "Sign in on InkNode to get started."}
          </p>
          <button
            type="button"
            className="primary-btn auth-cta"
            onClick={() => openUrl(INKNODE_SIGN_IN_URL)}
          >
            Sign in with InkNode →
          </button>
        </section>
      )}

      {/* 4. Quick-Launch Action Row */}
      <div className="quick-actions">
        <button
          type="button"
          className="primary-btn"
          onClick={() => openUrl("https://masterji.co/blogs")}
        >
          Open MasterJi Blogs ↗
        </button>
        <button
          type="button"
          className="secondary-btn"
          onClick={() => openUrl(`${INKNODE_APP_URL}/write?new=1`)}
        >
          New Draft ↗
        </button>
      </div>
    </div>
  );
}

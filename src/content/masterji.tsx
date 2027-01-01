import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { bridgeApi } from "../api";
import { computeSimilarityScore, rankPostsByTitle, type RankedPost } from "../similarity";
import type {
  CachedMasterjiBlog,
  MasterjiAssignmentPayload,
  PublishedPost,
  QueuedSubmissionItem,
  SuggestionItem,
  SyncedAssignment,
} from "../types";

function getHostFont(): string {
  try {
    return (
      window.getComputedStyle(document.body).fontFamily ||
      "Inter, system-ui, -apple-system, sans-serif"
    );
  } catch {
    return "Inter, system-ui, -apple-system, sans-serif";
  }
}

/**
 * Shared Shadow DOM CSS matching MasterJi pill geometry + InkNode monochrome editorial palette
 */
function buildShadowCss(hostFont: string): string {
  return `
  :host {
    all: initial;
    display: inline-flex;
    align-items: center;
    vertical-align: middle;
    line-height: 1;
    font-family: ${hostFont};
    color: #fafafa;
  }
  * {
    box-sizing: border-box;
    font-family: inherit;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border-radius: 9999px;
    font-family: ${hostFont};
    font-size: 13px;
    font-weight: 500;
    line-height: 1;
    height: 36px;
    padding: 0 16px;
    cursor: pointer;
    border: 1px solid #2e2e34;
    background: #18181b;
    color: #fafafa;
    box-shadow: none;
    transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease, opacity 0.14s ease;
    white-space: nowrap;
    text-decoration: none;
  }
  .btn:hover:not(:disabled) {
    background: #27272a;
    border-color: #3f3f46;
    color: #fafafa;
  }
  .btn:disabled {
    opacity: 0.6;
    cursor: default;
  }
  .btn-ivory {
    background: #fafafa;
    border-color: #fafafa;
    color: #09090b;
    font-weight: 500;
  }
  .btn-ivory:hover:not(:disabled) {
    background: #e4e4e7;
    border-color: #e4e4e7;
    color: #09090b;
  }
  .btn-card .nib-icon {
    width: 11px;
    height: 11px;
  }
  .btn-card {
    height: 26px;
    padding: 0 11px;
    font-size: 12px;
    font-weight: 500;
    line-height: 1;
    background: #18181b;
    border: 1px solid #2e2e34;
    color: #e4e4e7;
  }
  .btn-card:hover:not(:disabled) {
    background: #27272a;
    border-color: #3f3f46;
    color: #fafafa;
  }
  .btn-picker {
    height: 28px;
    padding: 0 12px;
    font-size: 12px;
    font-weight: 500;
    background: #fafafa;
    border: 1px solid #fafafa;
    color: #09090b;
    box-shadow: none;
  }
  .btn-picker:hover:not(:disabled) {
    background: #e4e4e7;
    border-color: #e4e4e7;
    color: #09090b;
  }
  .btn-picker .nib-icon {
    width: 12px;
    height: 12px;
  }
  .btn-modal-secondary {
    height: 36px;
    padding: 0 16px;
    font-size: 13px;
    font-weight: 500;
    background: #27272a;
    border: none;
    color: #f4f4f5;
  }
  .btn-modal-secondary:hover:not(:disabled) {
    background: #3f3f46;
    color: #fafafa;
  }
  .synced-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #10b981;
    flex-shrink: 0;
  }
  .btn-synced {
    background: rgba(16, 185, 129, 0.12);
    border: 1px solid rgba(16, 185, 129, 0.35);
    color: #34d399;
  }
  .btn-synced:hover:not(:disabled) {
    background: rgba(16, 185, 129, 0.2);
    border-color: rgba(16, 185, 129, 0.5);
    color: #6ee7b7;
  }
  .nib-icon {
    width: 13px;
    height: 13px;
    flex-shrink: 0;
  }
  .badge-autofill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    margin-top: 6px;
    padding: 0 10px;
    height: 24px;
    border-radius: 9999px;
    font-size: 11.5px;
    font-weight: 500;
    color: #34d399;
    background: rgba(16, 185, 129, 0.12);
    border: 1px solid rgba(16, 185, 129, 0.35);
  }
  .popover {
    position: absolute;
    right: 0;
    bottom: calc(100% + 8px);
    width: 340px;
    max-width: 90vw;
    max-height: 360px;
    background: #121215;
    border: 1px solid #27272a;
    border-radius: 12px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
    overflow: hidden;
    display: flex;
    flex-direction: column;
    z-index: 2147483647;
  }
  .popover-header {
    padding: 10px 14px;
    background: #121215;
    border-bottom: 1px solid #1f1f23;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12.5px;
    font-weight: 600;
    color: #fafafa;
  }
  .popover-header-title {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }
  .popover-header-title .nib-icon {
    width: 13px;
    height: 13px;
    color: #a1a1aa;
  }
  .popover-close {
    all: unset;
    cursor: pointer;
    width: 22px;
    height: 22px;
    border-radius: 9999px;
    display: grid;
    place-items: center;
    color: #71717a;
    font-size: 15px;
    line-height: 1;
    transition: background 0.12s ease, color 0.12s ease;
  }
  .popover-close:hover {
    background: #1e1e22;
    color: #fafafa;
  }
  .popover-search-wrap {
    padding: 8px 12px;
    background: #121215;
    border-bottom: 1px solid #1f1f23;
  }
  .popover-search {
    width: 100%;
    height: 30px;
    padding: 0 12px;
    border-radius: 9999px;
    border: 1px solid #27272a;
    background: #18181b;
    color: #fafafa;
    font-size: 12px;
    outline: none;
    transition: border-color 0.12s ease;
  }
  .popover-search::placeholder {
    color: #71717a;
  }
  .popover-search:focus {
    border-color: #52525b;
  }
  .popover-list {
    max-height: 240px;
    overflow-y: auto;
    padding: 0;
  }
  .post-item {
    all: unset;
    display: flex;
    flex-direction: column;
    gap: 3px;
    width: 100%;
    padding: 10px 14px;
    cursor: pointer;
    border-bottom: 1px solid #1c1c20;
    transition: background 0.12s ease;
    box-sizing: border-box;
  }
  .post-item:last-child {
    border-bottom: none;
  }
  .post-item:hover {
    background: #18181c;
  }
  .post-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .post-title {
    font-size: 12.5px;
    font-weight: 500;
    color: #fafafa;
    line-height: 1.35;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .best-badge {
    flex-shrink: 0;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.01em;
    color: #09090b;
    background: #fafafa;
    border-radius: 9999px;
    padding: 2px 7px;
  }
  .post-url {
    font-size: 11px;
    color: #71717a;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .popover-empty {
    padding: 18px 16px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .empty-title {
    font-size: 13px;
    font-weight: 500;
    color: #e4e4e7;
  }
  .empty-sub {
    margin-top: 4px;
    font-size: 11.5px;
    color: #71717a;
    line-height: 1.4;
  }
  .empty-cta {
    margin-top: 12px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 28px;
    padding: 0 12px;
    border-radius: 9999px;
    background: #18181b;
    border: 1px solid #2e2e34;
    color: #fafafa;
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.12s ease, border-color 0.12s ease;
  }
  .empty-cta:hover {
    background: #222226;
    border-color: #3f3f46;
  }
  .popover-loading {
    padding: 18px 16px;
    text-align: center;
    font-size: 12px;
    color: #71717a;
  }
  .toast {
    position: fixed;
    bottom: 20px;
    right: 20px;
    z-index: 2147483647;
    padding: 10px 16px;
    border-radius: 9999px;
    background: #141417;
    border: 1px solid #2e2e34;
    color: #fafafa;
    font-family: ${hostFont};
    font-size: 12.5px;
    font-weight: 500;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .toast.ok {
    border-color: rgba(16, 185, 129, 0.45);
  }
  .toast.err {
    border-color: rgba(239, 68, 68, 0.45);
  }
  .popover-anchor {
    position: relative;
    display: inline-flex;
    align-items: center;
    vertical-align: middle;
    line-height: 1;
  }
`;
}

function NibSparkIcon() {
  return (
    <svg className="nib-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="4" width="12" height="3.2" rx="1.4" />
      <rect x="9.6" y="6.8" width="4.8" height="10.4" />
      <rect x="6" y="16.8" width="12" height="3.2" rx="1.4" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Global sync state cache inside content script
// ---------------------------------------------------------------------------

const syncedMap = new Map<string, SyncedAssignment>();
const importingIds = new Set<string>();
let isBatchImporting = false;
let queuedItems: QueuedSubmissionItem[] = [];
const autoFilledModals = new WeakSet<Element>();
const cardUpdaters = new Set<() => void>();

function notifyCardUpdaters() {
  for (const fn of cardUpdaters) {
    fn();
  }
}

const liveCapturedBlogs = new Map<string, CachedMasterjiBlog>();

function mergeCapturedEntry(
  target: Map<string, CachedMasterjiBlog>,
  entry: CachedMasterjiBlog,
) {
  if (!entry?.id) return;
  const prev = target.get(entry.id);
  if (!prev) {
    target.set(entry.id, entry);
    return;
  }
  target.set(entry.id, {
    ...prev,
    ...entry,
    submissionsCount: Math.max(
      prev.submissionsCount ?? 0,
      entry.submissionsCount ?? 0,
    ),
    isSubmitted: Boolean(prev.isSubmitted || entry.isSubmitted),
    guidelinesText: entry.guidelinesText || prev.guidelinesText,
    topicsToCover:
      entry.topicsToCover && entry.topicsToCover.length > 0
        ? entry.topicsToCover
        : prev.topicsToCover,
    suggestions:
      entry.suggestions && entry.suggestions.length > 0
        ? entry.suggestions
        : prev.suggestions,
    diagramIdeas:
      entry.diagramIdeas && entry.diagramIdeas.length > 0
        ? entry.diagramIdeas
        : prev.diagramIdeas,
  });
}

function getCapturedBlogs(): CachedMasterjiBlog[] {
  const fromMap = new Map<string, CachedMasterjiBlog>();

  const w = window as Window & {
    __INKNODE_CAPTURED_BLOGS__?: CachedMasterjiBlog[];
    __INKNODE_MASTERJI_CACHE__?: Record<string, CachedMasterjiBlog>;
  };

  // 1. Seed from live postMessage captures
  for (const entry of liveCapturedBlogs.values()) {
    mergeCapturedEntry(fromMap, entry);
  }

  // 2. Read sessionStorage (bridges MAIN-world interceptor to ISOLATED content script)
  try {
    const raw = sessionStorage.getItem("inknode:captured_blogs");
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === "object" && "id" in item && "title" in item) {
            mergeCapturedEntry(fromMap, item as CachedMasterjiBlog);
          }
        }
      }
    }
  } catch {
    // Ignore parse/storage errors
  }

  // 3. Also include any in-memory globals if present
  if (Array.isArray(w.__INKNODE_CAPTURED_BLOGS__)) {
    for (const entry of w.__INKNODE_CAPTURED_BLOGS__) {
      if (entry?.id) mergeCapturedEntry(fromMap, entry);
    }
  }

  if (w.__INKNODE_MASTERJI_CACHE__) {
    for (const [key, entry] of Object.entries(w.__INKNODE_MASTERJI_CACHE__)) {
      if (!key.startsWith("title:") && entry?.id) {
        mergeCapturedEntry(fromMap, entry);
      }
    }
  }

  return Array.from(fromMap.values());
}

function getMasterjiCache(): Record<string, CachedMasterjiBlog> {
  const out: Record<string, CachedMasterjiBlog> = {};
  for (const entry of getCapturedBlogs()) {
    out[entry.id] = entry;
    if (entry.title) {
      out[`title:${entry.title.toLowerCase().trim()}`] = entry;
    }
  }
  return out;
}

function slugIdFromTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "masterji-assignment"
  );
}

function findCachedAssignment(title: string, explicitId?: string | null): CachedMasterjiBlog | null {
  const cache = getMasterjiCache();
  if (explicitId && cache[explicitId]) {
    return cache[explicitId];
  }
  const byTitle = cache[`title:${title.toLowerCase().trim()}`];
  if (byTitle) return byTitle;

  const entries = Object.values(cache);
  let best: { entry: CachedMasterjiBlog; score: number } | null = null;
  for (const entry of entries) {
    const score = computeSimilarityScore(title, entry.title);
    if (score >= 0.7 && (!best || score > best.score)) {
      best = { entry, score };
    }
  }
  return best?.entry ?? null;
}

function getSyncedForAssignment(masterjiId: string, title: string): SyncedAssignment | undefined {
  const direct = syncedMap.get(masterjiId);
  if (direct) return direct;
  const normalizedTitle = title.toLowerCase().trim();
  for (const item of syncedMap.values()) {
    if (item.title.toLowerCase().trim() === normalizedTitle) {
      return item;
    }
  }
  return undefined;
}

async function refreshSyncState() {
  const [syncRes, queueRes] = await Promise.all([bridgeApi.getSyncState(), bridgeApi.getQueue()]);
  if (syncRes.ok && syncRes.data?.assignments) {
    syncedMap.clear();
    for (const item of syncRes.data.assignments) {
      syncedMap.set(item.masterjiAssignmentId, item);
    }
    notifyCardUpdaters();
  }
  if (queueRes.ok && queueRes.data?.items) {
    queuedItems = queueRes.data.items;
  }
}

// ---------------------------------------------------------------------------
// Toast notification in isolated Shadow DOM
// ---------------------------------------------------------------------------

let toastRootEl: HTMLElement | null = null;
let toastTimer: number | null = null;

function showToast(message: string, variant: "ok" | "err" = "ok") {
  if (!toastRootEl) {
    toastRootEl = document.createElement("div");
    toastRootEl.setAttribute("data-inknode-toast", "true");
    toastRootEl.style.position = "fixed";
    toastRootEl.style.bottom = "0";
    toastRootEl.style.right = "0";
    toastRootEl.style.width = "0";
    toastRootEl.style.height = "0";
    toastRootEl.style.overflow = "visible";
    toastRootEl.style.pointerEvents = "none";
    toastRootEl.style.zIndex = "2147483647";
    document.body.appendChild(toastRootEl);
    toastRootEl.attachShadow({ mode: "open" });
  }
  const shadow = toastRootEl.shadowRoot!;
  shadow.innerHTML = `<style>${buildShadowCss(getHostFont())}</style><div class="toast ${variant}">${variant === "ok" ? "✓" : "⚠"} ${escapeHtml(message)}</div>`;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    if (toastRootEl?.shadowRoot) {
      toastRootEl.shadowRoot.innerHTML = "";
    }
  }, 3600);
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ---------------------------------------------------------------------------
// Native React-compatible input setter
// ---------------------------------------------------------------------------

function fillReactInput(input: HTMLInputElement, value: string) {
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set;
  if (nativeSetter) {
    nativeSetter.call(input, value);
  } else {
    input.value = value;
  }
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

// ---------------------------------------------------------------------------
// DOM extractors for cards and modals
// ---------------------------------------------------------------------------

function extractCategoryTag(root: Element): string | null {
  const badges = Array.from(root.querySelectorAll<HTMLElement>("span, div, a")).filter((el) => {
    if (el.children.length > 0) return false;
    const text = (el.textContent || "").trim();
    if (text.length < 2 || text.length > 28) return false;
    if (/^(submissions?|due|close|submit|timeline|more|active|draft|pending|completed|import)/i.test(text)) {
      return false;
    }
    const cls = String(el.className || "");
    return /badge|tag|chip|pill|rounded-full/i.test(cls);
  });

  // Prefer tech-like tags over cohort labels
  for (const badge of badges) {
    const text = (badge.textContent || "").trim();
    if (!/cohort|batch|week|module/i.test(text)) {
      return text;
    }
  }
  return null;
}

function scrapeListSection(root: Element, headingRegex: RegExp): SuggestionItem[] {
  const headings = Array.from(root.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6, strong, p, div")).filter(
    (el) => {
      if (el.children.length > 2) return false;
      const text = (el.textContent || "").trim();
      return text.length < 60 && headingRegex.test(text);
    },
  );

  for (const heading of headings) {
    // Walk siblings or next container to locate the list
    let listEl: Element | null = heading.nextElementSibling;
    for (let step = 0; step < 3 && listEl; step++) {
      if (listEl.tagName === "UL" || listEl.tagName === "OL") {
        break;
      }
      const nested = listEl.querySelector("ul, ol");
      if (nested) {
        listEl = nested;
        break;
      }
      listEl = listEl.nextElementSibling;
    }

    if (!listEl || (listEl.tagName !== "UL" && listEl.tagName !== "OL")) continue;

    const topLis = Array.from(listEl.children).filter((c) => c.tagName === "LI");
    const items: SuggestionItem[] = [];

    for (const li of topLis) {
      // Collect nested sub-bullets (e.g., E-commerce, Social media, Blogging platforms)
      const nestedList = li.querySelector("ul, ol");
      const subItems = nestedList
        ? Array.from(nestedList.querySelectorAll(":scope > li"))
            .map((sub) => (sub.textContent || "").replace(/\s+/g, " ").trim())
            .filter(Boolean)
        : [];

      const clone = li.cloneNode(true) as HTMLElement;
      clone.querySelectorAll("ul, ol").forEach((n) => n.remove());
      const text = (clone.textContent || "").replace(/\s+/g, " ").trim();
      if (!text) continue;

      if (subItems.length > 0) {
        items.push({ text, subItems });
      } else {
        items.push(text);
      }
    }

    if (items.length > 0) {
      return items;
    }
  }

  return [];
}

function flattenToStrings(items: SuggestionItem[]): string[] {
  const out: string[] = [];
  for (const item of items) {
    if (typeof item === "string") out.push(item);
    else {
      out.push(item.text);
      if (item.subItems) out.push(...item.subItems);
    }
  }
  return out;
}

function extractCardPayload(card: Element): MasterjiAssignmentPayload {
  const heading =
    card.querySelector<HTMLElement>("h1, h2, h3, h4, [class*='title' i]")?.textContent?.trim() ??
    "";
  const explicitId =
    card.getAttribute("data-assignment-id") ||
    card.getAttribute("data-blog-id") ||
    card.getAttribute("data-id") ||
    null;

  const title = heading || card.textContent?.trim().split("\n")[0]?.slice(0, 120) || "Untitled Assignment";
  const cached = findCachedAssignment(title, explicitId);

  const cohortEl = card.querySelector<HTMLElement>("[class*='cohort' i], [class*='badge' i]");
  const categoryTag = cached?.categoryTag ?? extractCategoryTag(card);
  const dueMatch = (card.textContent || "").match(/due(?:\s+on|\s+date)?\s*[:\-]?\s*([A-Za-z0-9,\s/-]{4,24})/i);

  const resolvedId = cached?.id || explicitId || slugIdFromTitle(title);
  const resolvedBatch = cached?.cohort ?? cohortEl?.textContent?.trim() ?? null;

  return {
    masterjiAssignmentId: resolvedId,
    source: "masterji",
    externalId: resolvedId,
    batchName: resolvedBatch,
    title: cached?.title || title,
    cohort: resolvedBatch,
    categoryTag,
    dueDate: cached?.dueDate ?? dueMatch?.[1]?.trim() ?? null,
    guidelinesText: cached?.guidelinesText ?? "",
    topicsToCover: cached?.topicsToCover ?? [],
    suggestions: cached?.suggestions ?? [],
    diagramIdeas: cached?.diagramIdeas ?? [],
  };
}

function extractModalPayload(modal: Element): MasterjiAssignmentPayload {
  const titleEl = modal.querySelector<HTMLElement>("h1, h2, h3, [class*='title' i]");
  const title = titleEl?.textContent?.trim() || "MasterJi Blog Assignment";
  const cached = findCachedAssignment(title);

  const fullText = (modal as HTMLElement).innerText || modal.textContent || "";

  // Scrape structured DOM lists first (preserves nested sub-bullets!)
  let suggestions: SuggestionItem[] = scrapeListSection(modal, /^suggestions?\s*:?$/i);
  if (suggestions.length === 0 && cached?.suggestions?.length) {
    suggestions = cached.suggestions;
  }

  let topicsToCover: string[] = flattenToStrings(
    scrapeListSection(modal, /^(?:topics?\s+to\s+cover|guidelines?|requirements?)\s*:?$/i),
  );
  if (topicsToCover.length === 0 && cached?.topicsToCover?.length) {
    topicsToCover = cached.topicsToCover;
  }

  let diagramIdeas: string[] = flattenToStrings(
    scrapeListSection(modal, /^diagram\s+ideas?\s*:?$/i),
  );
  if (diagramIdeas.length === 0 && cached?.diagramIdeas?.length) {
    diagramIdeas = [...cached.diagramIdeas];
  }

  // Text fallback for diagram ideas
  if (diagramIdeas.length === 0) {
    const diagramSplit = fullText.split(/diagram\s+ideas\s*:?/i);
    if (diagramSplit.length > 1) {
      const afterDiagrams = diagramSplit[1].split(/(?:suggestions?|submission|enter blog url|close|submit)/i)[0] ?? "";
      const parsedIdeas = afterDiagrams
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim())
        .filter((l) => l.length > 3 && l.length < 220);
      if (parsedIdeas.length > 0) diagramIdeas = parsedIdeas;
    }
  }

  // Text fallback for suggestions
  if (suggestions.length === 0) {
    const suggSplit = fullText.split(/\bsuggestions?\s*:?/i);
    if (suggSplit.length > 1) {
      const afterSugg = suggSplit[1].split(/(?:diagram\s+ideas?|submission|enter blog url|close|submit)/i)[0] ?? "";
      const parsedSugg = afterSugg
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim())
        .filter((l) => l.length > 3 && l.length < 260);
      if (parsedSugg.length > 0) suggestions = parsedSugg;
    }
  }

  let guidelinesText = cached?.guidelinesText || "";
  if (!guidelinesText) {
    const guidelineSplit = fullText.split(/(?:guidelines?|topics?\s+to\s+cover)\s*:?/i);
    const candidate = guidelineSplit.length > 1 ? guidelineSplit[1] : fullText;
    guidelinesText = candidate
      .split(/(?:suggestions?|diagram\s+ideas?|enter blog url|submission link)/i)[0]
      .trim()
      .slice(0, 6000);
  }

  const cohortEl = modal.querySelector<HTMLElement>("[class*='cohort' i]");
  const categoryTag = cached?.categoryTag ?? extractCategoryTag(modal);
  const dueMatch = fullText.match(/due(?:\s+on|\s+date)?\s*[:\-]?\s*([A-Za-z0-9,\s/-]{4,24})/i);

  const modalResolvedId = cached?.id || slugIdFromTitle(title);
  const modalResolvedBatch = cached?.cohort ?? cohortEl?.textContent?.trim() ?? null;

  return {
    masterjiAssignmentId: modalResolvedId,
    source: "masterji",
    externalId: modalResolvedId,
    batchName: modalResolvedBatch,
    title: cached?.title || title,
    cohort: modalResolvedBatch,
    categoryTag,
    dueDate: cached?.dueDate ?? dueMatch?.[1]?.trim() ?? null,
    guidelinesText,
    topicsToCover,
    suggestions,
    diagramIdeas,
  };
}

// ---------------------------------------------------------------------------
// React UI components mounted inside isolated Shadow DOM roots
// ---------------------------------------------------------------------------

function createShadowMount(host: HTMLElement): { root: ReturnType<typeof createRoot>; shadow: ShadowRoot } {
  host.style.display = "inline-flex";
  host.style.alignItems = "center";
  host.style.verticalAlign = "middle";
  host.style.lineHeight = "1";

  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = buildShadowCss(getHostFont());
  const container = document.createElement("div");
  container.style.display = "inline-flex";
  container.style.alignItems = "center";
  shadow.appendChild(style);
  shadow.appendChild(container);
  return { root: createRoot(container), shadow };
}

function getActiveTabTotalCount(): number | null {
  // Prefer explicitly selected tab button (e.g., "Live (64)")
  const selected = document.querySelectorAll<HTMLElement>(
    '[role="tab"][aria-selected="true"], [data-selected="true"], button[aria-pressed="true"]',
  );
  for (const el of selected) {
    const match = (el.textContent || "").match(/\(\s*(\d+)\s*\)/);
    if (match) return parseInt(match[1], 10);
  }

  // Fallback: scan tab labels like Live (64) / Upcoming (N) / Past (N)
  const tabs = document.querySelectorAll<HTMLElement>('button, [role="tab"]');
  for (const el of tabs) {
    const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
    const match = txt.match(/^Live\s*\(\s*(\d+)\s*\)$/i);
    if (match) return parseInt(match[1], 10);
  }
  return null;
}

function findFirstBlogCardElement(): HTMLElement | null {
  const cards = getMasterJiCards();
  if (cards.length > 0 && cards[0].cardEl) {
    return cards[0].cardEl;
  }

  const byAttr = document.querySelector<HTMLElement>("[data-blog-id]");
  if (byAttr) return byAttr;

  const candidates = document.querySelectorAll<HTMLElement>("div, article, section");
  for (const el of candidates) {
    if (el.closest("[data-inknode-injected], [data-inknode-card-pill]")) continue;
    const text = el.textContent || "";
    if (/\bSubmissions?\s*:\s*\d+/i.test(text) || /\bSubmit\b/i.test(text)) {
      if (el.children.length > 0 && el.offsetHeight > 80 && el.offsetHeight < 900) {
        return el;
      }
    }
  }
  return null;
}

function findScrollableListContainer(): HTMLElement | null {
  const startCard = findFirstBlogCardElement();
  let el: HTMLElement | null = startCard?.parentElement ?? null;

  while (el && el !== document.body && el !== document.documentElement) {
    if (!el.closest("[data-inknode-injected], [data-inknode-card-pill]")) {
      const style = window.getComputedStyle(el);
      const isScrollableY = /(auto|scroll)/.test(style.overflowY);
      if (isScrollableY && el.scrollHeight > el.clientHeight + 20) {
        logDebug(
          "Found scrollable card container via ancestor walk:",
          el.tagName,
          el.className,
          { scrollHeight: el.scrollHeight, clientHeight: el.clientHeight },
        );
        return el;
      }
    }
    el = el.parentElement;
  }

  const docScroller = (document.scrollingElement as HTMLElement | null) || document.documentElement;
  logDebug("Falling back to document.scrollingElement for pagination scroll:", {
    scrollHeight: docScroller?.scrollHeight,
    clientHeight: docScroller?.clientHeight,
  });
  return null;
}

interface ProgressiveScrapeResult {
  collected: Map<string, MasterjiAssignmentPayload>;
  submittedTitles: Set<string>;
}

async function loadAllPaginatedCards(): Promise<ProgressiveScrapeResult> {
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const normalizeTitleKey = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();

  const targetTotal = getActiveTabTotalCount();
  const innerContainer = findScrollableListContainer();
  const scroller =
    innerContainer ||
    (document.scrollingElement as HTMLElement | null) ||
    document.documentElement;

  const getScrollTop = () => (innerContainer ? innerContainer.scrollTop : window.scrollY);
  const setScrollTop = (top: number) => {
    if (innerContainer) {
      innerContainer.scrollTop = top;
    } else {
      window.scrollTo({ top, behavior: "auto" });
    }
  };

  const collected = new Map<string, MasterjiAssignmentPayload>();
  const submittedTitles = new Set<string>();

  const harvestVisibleCards = () => {
    const cards = getMasterJiCards();
    for (const cardInfo of cards) {
      const tk = normalizeTitleKey(cardInfo.title);
      if (cardInfo.isSubmitted) {
        submittedTitles.add(tk);
        continue;
      }
      const domPayload = extractCardPayload(cardInfo.cardEl);
      domPayload.title = cardInfo.title || domPayload.title;
      domPayload.cohort = cardInfo.cohort || domPayload.cohort;
      const key = domPayload.masterjiAssignmentId || tk;
      if (!key) continue;
      if (!collected.has(key)) {
        collected.set(key, domPayload);
      } else {
        const prev = collected.get(key)!;
        collected.set(key, {
          ...prev,
          ...domPayload,
          guidelinesText:
            domPayload.guidelinesText &&
            domPayload.guidelinesText.length > (prev.guidelinesText || "").length
              ? domPayload.guidelinesText
              : prev.guidelinesText,
          diagramIdeas:
            domPayload.diagramIdeas && domPayload.diagramIdeas.length > 0
              ? domPayload.diagramIdeas
              : prev.diagramIdeas,
        });
      }
    }
  };

  // Harvest whatever is already mounted before scrolling
  harvestVisibleCards();

  const getTotalDiscoveredCount = () => {
    const apiItems = getCapturedBlogs();
    const seen = new Set<string>();
    for (const k of collected.keys()) seen.add(k);
    for (const tk of submittedTitles) seen.add(`sub:${tk}`);
    for (const item of apiItems) {
      const tk = normalizeTitleKey(item.title || "");
      seen.add(item.isSubmitted || (item.submissionsCount ?? 0) > 0 ? `sub:${tk}` : item.id || tk);
    }
    return seen.size;
  };

  const getEffectiveKnownCount = () =>
    Math.max(collected.size + submittedTitles.size, getTotalDiscoveredCount());

  // Wait up to maxWaitMs (polling every 250ms + MutationObserver) for new cards/scrollHeight
  const waitForPaginationSettle = async (
    prevScrollHeight: number,
    prevCount: number,
    maxWaitMs = 2500,
  ): Promise<boolean> => {
    let mutated = false;
    const observeRoot = innerContainer || document.body;
    const observer = new MutationObserver(() => {
      mutated = true;
    });
    try {
      observer.observe(observeRoot, { childList: true, subtree: true });
    } catch {
      // Ignore observe errors
    }

    const pollMs = 250;
    const maxPolls = Math.ceil(maxWaitMs / pollMs);
    try {
      for (let i = 0; i < maxPolls; i++) {
        await wait(pollMs);
        scheduleScan();
        harvestVisibleCards();
        const nextScrollHeight = scroller.scrollHeight;
        const nextCount = getEffectiveKnownCount();
        if (nextScrollHeight > prevScrollHeight + 10 || nextCount > prevCount) {
          logDebug("Pagination fetch settled with new items:", {
            prevScrollHeight,
            nextScrollHeight,
            prevCount,
            nextCount,
          });
          return true;
        }
        if (mutated && i >= 2) {
          mutated = false;
        }
      }
      return false;
    } finally {
      observer.disconnect();
    }
  };

  let idleBottomCycles = 0;
  const MAX_IDLE_BOTTOM_CYCLES = 2;
  const MAX_STEPS = 120;
  let verifiedScrollMoved = false;

  for (let step = 0; step < MAX_STEPS; step++) {
    if (targetTotal !== null && getEffectiveKnownCount() >= targetTotal) {
      logDebug("All Live target items discovered:", {
        targetTotal,
        known: getEffectiveKnownCount(),
      });
      break;
    }

    // 1. Click a "Load More" / "Show More" button if present
    const loadMoreBtn = Array.from(document.querySelectorAll<HTMLElement>("button")).find((btn) => {
      if (btn.closest("[data-inknode-injected], [data-inknode-card-pill]")) return false;
      const label = (btn.textContent || "").replace(/\s+/g, " ").trim();
      return /^(?:load|show)\s+more$/i.test(label) && !(btn as HTMLButtonElement).disabled;
    });

    if (loadMoreBtn) {
      const prevHeight = scroller.scrollHeight;
      const prevCount = getEffectiveKnownCount();
      loadMoreBtn.click();
      await waitForPaginationSettle(prevHeight, prevCount, 2500);
      idleBottomCycles = 0;
      continue;
    }

    const beforeTop = getScrollTop();
    const beforeHeight = scroller.scrollHeight;
    const beforeCount = getEffectiveKnownCount();
    const stepPx = Math.max(300, Math.floor(scroller.clientHeight * 0.75));
    const maxTop = Math.max(0, beforeHeight - scroller.clientHeight);
    const nextTop = Math.min(maxTop, beforeTop + stepPx);

    setScrollTop(nextTop);
    await wait(250);
    scheduleScan();
    harvestVisibleCards();

    const afterTop = getScrollTop();
    if (!verifiedScrollMoved && afterTop > beforeTop) {
      verifiedScrollMoved = true;
      logDebug("Verified scroll container moves:", { beforeTop, afterTop, stepPx });
    }

    const atBottom = afterTop + scroller.clientHeight >= scroller.scrollHeight - 10;
    const stuckAtMax = afterTop === beforeTop && maxTop > 0;

    if (atBottom || stuckAtMax || maxTop === 0) {
      const grew = await waitForPaginationSettle(beforeHeight, beforeCount, 2500);
      if (grew) {
        idleBottomCycles = 0;
      } else {
        idleBottomCycles += 1;
        logDebug("Bottom wait cycle unchanged:", {
          idleBottomCycles,
          scrollHeight: scroller.scrollHeight,
          collectedCount: collected.size,
          effectiveKnown: getEffectiveKnownCount(),
        });
        if (idleBottomCycles >= MAX_IDLE_BOTTOM_CYCLES) {
          break;
        }
      }
    } else {
      idleBottomCycles = 0;
    }
  }

  // Restore scroll position back to the top
  setScrollTop(0);

  return { collected, submittedTitles };
}

function ImportAllButton({ heightPx }: { heightPx: number }) {
  const [loading, setLoading] = useState(false);

  const handleImportAll = async () => {
    if (isBatchImporting || loading) return;
    isBatchImporting = true;
    setLoading(true);
    try {
      showToast("Scanning all assignments (scrolling page)...", "ok");
      const { collected: scrolledCards, submittedTitles: scrolledSubmitted } =
        await loadAllPaginatedCards();

      // Re-run card discovery live after pagination (DOM + incremental scroll harvest + API payload)
      const cards = getMasterJiCards();
      const captured = getCapturedBlogs();
      const byTitle = new Map<string, MasterjiAssignmentPayload>();
      const submittedTitles = new Set<string>(scrolledSubmitted);

      const normalizeTitleKey = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();

      for (const cardInfo of cards) {
        if (cardInfo.isSubmitted) {
          submittedTitles.add(normalizeTitleKey(cardInfo.title));
        }
      }

      // 1. Seed with rich captured /blogs API objects (skipping already-submitted entries)
      for (const entry of captured) {
        const key = normalizeTitleKey(entry.title);
        if (entry.isSubmitted || (entry.submissionsCount ?? 0) > 0 || submittedTitles.has(key)) {
          submittedTitles.add(key);
          continue;
        }
        byTitle.set(key, {
          masterjiAssignmentId: entry.id,
          source: "masterji",
          externalId: entry.id,
          batchName: entry.cohort ?? null,
          title: entry.title,
          cohort: entry.cohort ?? null,
          categoryTag: entry.categoryTag ?? null,
          dueDate: entry.dueDate ?? null,
          guidelinesText: entry.guidelinesText ?? "",
          topicsToCover: entry.topicsToCover ?? [],
          suggestions: entry.suggestions ?? [],
          diagramIdeas: entry.diagramIdeas ?? [],
        });
      }

      // 2. Merge incrementally harvested DOM cards (preserves virtualized rows that unmounted)
      const payloads: MasterjiAssignmentPayload[] = [];
      const seenIds = new Set<string>();
      const seenTitles = new Set<string>();

      const pushMerged = (domPayload: MasterjiAssignmentPayload) => {
        const tk = normalizeTitleKey(domPayload.title);
        if (submittedTitles.has(tk)) return;
        const richMatch = byTitle.get(tk);
        const merged = richMatch
          ? {
              ...domPayload,
              ...richMatch,
              cohort: richMatch.cohort ?? domPayload.cohort,
              dueDate: richMatch.dueDate ?? domPayload.dueDate,
            }
          : domPayload;
        if (seenIds.has(merged.masterjiAssignmentId) || (tk && seenTitles.has(tk))) return;
        seenIds.add(merged.masterjiAssignmentId);
        if (tk) seenTitles.add(tk);
        payloads.push(merged);
      };

      for (const domPayload of scrolledCards.values()) {
        pushMerged(domPayload);
      }

      for (const cardInfo of cards) {
        if (cardInfo.isSubmitted) continue;
        const domPayload = extractCardPayload(cardInfo.cardEl);
        domPayload.title = cardInfo.title || domPayload.title;
        domPayload.cohort = cardInfo.cohort || domPayload.cohort;
        pushMerged(domPayload);
      }

      // 3. Also include any remaining unsubmitted API-cached items not visible in DOM
      for (const [key, entry] of byTitle.entries()) {
        if (submittedTitles.has(key) || seenIds.has(entry.masterjiAssignmentId) || seenTitles.has(key)) continue;
        seenIds.add(entry.masterjiAssignmentId);
        seenTitles.add(key);
        payloads.push(entry);
      }

      if (payloads.length === 0) {
        showToast(
          submittedTitles.size > 0
            ? "No pending assignments left — all loaded cards are submitted."
            : "No assignment cards found on this page.",
          submittedTitles.size > 0 ? "ok" : "err",
        );
        return;
      }

      const unsyncedPayloads = payloads.filter(
        (p) => !getSyncedForAssignment(p.masterjiAssignmentId, p.title),
      );

      if (unsyncedPayloads.length === 0) {
        showToast("All pending assignments are already drafted in InkNode.", "ok");
        return;
      }

      for (const p of unsyncedPayloads) {
        importingIds.add(p.masterjiAssignmentId);
      }
      notifyCardUpdaters();

      // Chunk batch imports into 12 items per request to avoid Vercel timeouts / 413 limits
      const CHUNK_SIZE = 12;
      let totalImported = 0;
      let failedChunks = 0;
      let processed = 0;

      for (let i = 0; i < unsyncedPayloads.length; i += CHUNK_SIZE) {
        const chunk = unsyncedPayloads.slice(i, i + CHUNK_SIZE);
        processed += chunk.length;
        showToast(
          `Importing ${processed} of ${unsyncedPayloads.length} pending drafts...`,
          "ok",
        );

        const res = await bridgeApi.importBatch(chunk);
        for (const p of chunk) {
          importingIds.delete(p.masterjiAssignmentId);
        }

        if (res.ok && res.data) {
          totalImported += res.data.importedCount;
        } else {
          failedChunks += 1;
          if (res.status === 401) {
            showToast(res.error || "Sign in with InkNode extension first.", "err");
            break;
          }
        }
        notifyCardUpdaters();
      }

      await refreshSyncState();
      if (failedChunks > 0) {
        showToast(
          `Imported ${totalImported} draft${totalImported === 1 ? "" : "s"} (${failedChunks} batch${failedChunks === 1 ? "" : "es"} failed — retry anytime).`,
          totalImported > 0 ? "ok" : "err",
        );
      } else {
        showToast(
          totalImported > 0
            ? `Imported ${totalImported} pending draft${totalImported === 1 ? "" : "s"} to InkNode`
            : "All pending assignments are already drafted in InkNode",
          "ok",
        );
      }
    } finally {
      isBatchImporting = false;
      setLoading(false);
      notifyCardUpdaters();
    }
  };

  return (
    <button
      type="button"
      className="btn btn-ivory"
      style={{ height: `${heightPx}px` }}
      disabled={loading}
      onClick={handleImportAll}
      title="Batch import all visible MasterJi blog assignments into InkNode as drafts"
    >
      <NibSparkIcon />
      <span>{loading ? "Importing..." : "Import All to InkNode"}</span>
    </button>
  );
}

function CardImportButton({ card }: { card: Element }) {
  const initialPayload = extractCardPayload(card);
  const [loading, setLoading] = useState(() => importingIds.has(initialPayload.masterjiAssignmentId));
  const [synced, setSynced] = useState<SyncedAssignment | undefined>(() => {
    return getSyncedForAssignment(initialPayload.masterjiAssignmentId, initialPayload.title);
  });

  useEffect(() => {
    const updater = () => {
      const p = extractCardPayload(card);
      setSynced(getSyncedForAssignment(p.masterjiAssignmentId, p.title));
      setLoading(importingIds.has(p.masterjiAssignmentId));
    };
    cardUpdaters.add(updater);
    return () => {
      cardUpdaters.delete(updater);
    };
  }, [card]);

  const handleClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (synced) {
      await bridgeApi.openTab(synced.draftUrl);
      return;
    }

    const payload = extractCardPayload(card);
    if (importingIds.has(payload.masterjiAssignmentId)) {
      return;
    }

    importingIds.add(payload.masterjiAssignmentId);
    setLoading(true);
    notifyCardUpdaters();

    try {
      const res = await bridgeApi.importBatch([payload]);
      if (!res.ok || !res.data) {
        showToast(res.error || "Sign in with InkNode extension first.", "err");
        return;
      }
      await refreshSyncState();
      const created = res.data.created[0] ?? res.data.skipped[0];
      if (created) {
        setSynced({
          masterjiAssignmentId: created.masterjiAssignmentId,
          title: created.title,
          status: "IMPORTED",
          inknodePostId: created.inknodePostId,
          draftUrl: created.draftUrl,
        });
      }
      showToast(
        res.data.importedCount > 0 ? "Draft created in InkNode!" : "Already drafted in InkNode ✓",
        "ok",
      );
    } finally {
      importingIds.delete(payload.masterjiAssignmentId);
      setLoading(false);
      notifyCardUpdaters();
    }
  };

  const stopHostBubble = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <button
      type="button"
      className={`btn btn-card ${synced ? "btn-synced" : ""}`}
      disabled={loading}
      onPointerDown={stopHostBubble}
      onMouseDown={stopHostBubble}
      onClick={handleClick}
      title={synced ? "Open this draft in InkNode" : "Import assignment prompt as an InkNode draft"}
    >
      <NibSparkIcon />
      <span>{loading ? "Importing..." : synced ? "Drafted in InkNode ↗" : "Import to InkNode"}</span>
    </button>
  );
}

function ModalImportPromptButton({ modal, heightPx }: { modal: Element; heightPx: number }) {
  const [loading, setLoading] = useState(false);
  const [doneUrl, setDoneUrl] = useState<string | null>(() => {
    const p = extractModalPayload(modal);
    return getSyncedForAssignment(p.masterjiAssignmentId, p.title)?.draftUrl ?? null;
  });

  const handleImport = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (doneUrl) {
      await bridgeApi.openTab(doneUrl);
      return;
    }

    setLoading(true);
    try {
      const payload = extractModalPayload(modal);
      const res = await bridgeApi.importBatch([payload]);
      if (!res.ok || !res.data) {
        showToast(res.error || "Sign in with InkNode extension first.", "err");
        return;
      }
      await refreshSyncState();
      const row = res.data.created[0] ?? res.data.skipped[0];
      if (row) {
        setDoneUrl(row.draftUrl);
      }
      showToast("Prompt & Diagram Ideas imported to InkNode!", "ok");
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      className="btn btn-ivory"
      style={{ height: `${heightPx}px`, padding: "0 15px", fontSize: "13px" }}
      disabled={loading}
      onClick={handleImport}
    >
      <NibSparkIcon />
      <span>{loading ? "Importing..." : doneUrl ? "Open Draft ↗" : "Import to InkNode"}</span>
    </button>
  );
}

function GetFromInknodeControl({
  modal,
  input,
}: {
  modal: Element;
  input: HTMLInputElement;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posts, setPosts] = useState<RankedPost[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  const modalPayload = extractModalPayload(modal);
  const syncedDraft = getSyncedForAssignment(modalPayload.masterjiAssignmentId, modalPayload.title);

  // Close popover cleanly on outside click or Escape (stopping propagation so modal stays open)
  useEffect(() => {
    if (!open) return;

    const handleDocClick = () => {
      setOpen(false);
      setSearchQuery("");
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        setSearchQuery("");
      }
    };

    document.addEventListener("click", handleDocClick);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("click", handleDocClick);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open]);

  const loadPosts = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await bridgeApi.getPublishedPosts();
      if (!res.ok || !res.data) {
        setError(res.status === 401 ? "Sign in via the InkNode extension popup first." : res.error || "Failed to load posts.");
        return;
      }
      const list: PublishedPost[] = res.data.posts ?? [];
      setPosts(rankPostsByTitle(list, modalPayload.title));
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const next = !open;
    setOpen(next);
    if (!next) {
      setSearchQuery("");
    }
    if (next && posts.length === 0) {
      void loadPosts();
    }
  };

  const handleSelect = (post: RankedPost) => {
    fillReactInput(input, post.url);
    setOpen(false);
    setSearchQuery("");
    showToast(`Filled "${post.title}"`, "ok");
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredPosts = normalizedQuery
    ? posts.filter(
        (post) =>
          post.title.toLowerCase().includes(normalizedQuery) ||
          post.slug.toLowerCase().includes(normalizedQuery) ||
          post.url.toLowerCase().includes(normalizedQuery) ||
          post.tags.some((t) => t.toLowerCase().includes(normalizedQuery)),
      )
    : posts;
  const visiblePosts = filteredPosts.slice(0, 3);

  return (
    <div className="popover-anchor">
      <button
        type="button"
        className="btn btn-picker"
        onClick={handleToggle}
        title="Pick one of your published InkNode blog posts"
      >
        <NibSparkIcon />
        <span>Get from InkNode</span>
      </button>

      {open && (
        <div className="popover" onClick={(e) => e.stopPropagation()}>
          <div className="popover-header">
            <span className="popover-header-title">
              <NibSparkIcon />
              <span>Published on InkNode</span>
            </span>
            <button
              type="button"
              className="popover-close"
              onClick={() => setOpen(false)}
              aria-label="Close"
            >
              ×
            </button>
          </div>
          {!loading && !error && posts.length > 0 && (
            <div className="popover-search-wrap">
              <input
                type="text"
                className="popover-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                placeholder="Search posts..."
                aria-label="Search published InkNode posts"
              />
            </div>
          )}
          <div className="popover-list">
            {loading && <div className="popover-loading">Loading published posts…</div>}
            {!loading && error && (
              <div className="popover-empty">
                <div className="empty-title">Unable to load posts</div>
                <div className="empty-sub">{error}</div>
              </div>
            )}
            {!loading && !error && posts.length === 0 && (
              <div className="popover-empty">
                <div className="empty-title">No published posts yet</div>
                <div className="empty-sub">
                  Publish your draft on InkNode to auto-fill its URL here.
                </div>
                <button
                  type="button"
                  className="empty-cta"
                  onClick={() => {
                    void bridgeApi.openTab(
                      syncedDraft?.draftUrl ?? "https://write-inknode.vercel.app/dashboard",
                    );
                    setOpen(false);
                  }}
                >
                  {syncedDraft ? "Open Draft on InkNode ↗" : "Open InkNode Studio ↗"}
                </button>
              </div>
            )}
            {!loading && !error && posts.length > 0 && visiblePosts.length === 0 && (
              <div className="popover-empty">
                <div className="empty-title">No matching posts</div>
                <div className="empty-sub">Try a different keyword.</div>
              </div>
            )}
            {!loading &&
              !error &&
              visiblePosts.map((post) => (
                <button
                  key={post.id}
                  type="button"
                  className="post-item"
                  onClick={() => handleSelect(post)}
                >
                  <div className="post-row">
                    <span className="post-title">{post.title}</span>
                    {post.isBestMatch && <span className="best-badge">Best match</span>}
                  </div>
                  <div className="post-url">{post.url.replace(/^https?:\/\//, "")}</div>
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// DOM Discovery & Injection
// ---------------------------------------------------------------------------

function logDebug(message: string, ...args: unknown[]) {
  console.debug(`[InkNode Extension] ${message}`, ...args);
}

function getMasterJiCards() {
  const buttons = Array.from(document.querySelectorAll<HTMLElement>("button"));
  const cards: Array<{
    cardEl: HTMLElement;
    title: string;
    cohort: string;
    submissionsEl: HTMLElement;
    footerEl: HTMLElement;
    submissionsCount: number;
    isSubmitted: boolean;
  }> = [];

  for (const btn of buttons) {
    if (btn.closest("[data-inknode-injected], [data-inknode-card-pill]")) continue;
    const text = btn.innerText || btn.textContent || "";
    const subMatches = text.match(/Submissions:\s*(\d+)/gi) || [];
    if (subMatches.length !== 1 || !/\b(?:Submit|Submitted)\b/i.test(text)) continue;

    // Find the exact "Submissions: N" leaf badge
    const allSpans = Array.from(btn.querySelectorAll<HTMLElement>("span, div, p"));
    const submissionsEl = allSpans.find((el) =>
      /^Submissions:\s*\d+$/i.test((el.textContent || "").trim()),
    );
    if (!submissionsEl || !submissionsEl.parentElement) continue;

    const countMatch = (submissionsEl.textContent || "").match(/Submissions:\s*(\d+)/i);
    const submissionsCount = countMatch ? parseInt(countMatch[1], 10) : 0;
    const isSubmitted =
      submissionsCount > 0 ||
      /Submissions:\s*[1-9]\d*/i.test(text) ||
      /\bSubmitted\b/i.test(text);

    // Extract title from lines of innerText
    const lines = text
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const title =
      lines.find(
        (l) =>
          l.length > 5 &&
          !/^(Web Dev Cohort|Cohort|Timeline|Start:|Due:|Submissions:|Submit|Submitted|Import to InkNode|Drafted in InkNode)/i.test(
            l,
          ),
      ) || "Untitled Assignment";

    const cohort = lines.find((l) => /Cohort/i.test(l)) || "";
    cards.push({
      cardEl: btn,
      title,
      cohort,
      submissionsEl,
      footerEl: submissionsEl.parentElement,
      submissionsCount,
      isSubmitted,
    });
  }

  console.debug("[InkNode] Matched MasterJi cards:", cards.length);
  return cards;
}

function alignHostWithSibling(host: HTMLElement, sibling: Element) {
  const parent = host.parentElement;
  const parentStyle = parent ? window.getComputedStyle(parent) : null;
  const siblingStyle = window.getComputedStyle(sibling);

  // Match horizontal gap cleanly (avoid doubling gap if parent flex already has gap),
  // while preserving explicit `margin-right: auto` used for justify-between left-grouping
  const existingGap = parentStyle ? parseFloat(parentStyle.columnGap || parentStyle.gap || "0") : 0;
  if (existingGap >= 4 && host.style.marginLeft && host.style.marginLeft !== "auto") {
    host.style.marginLeft = "0px";
  }
  if (existingGap >= 4 && host.style.marginRight && host.style.marginRight !== "auto") {
    host.style.marginRight = "0px";
  }

  // Copy vertical alignment context
  host.style.display = "inline-flex";
  host.style.alignItems = "center";
  host.style.alignSelf = "center";
  host.style.flexShrink = "0";
  host.style.verticalAlign = siblingStyle.verticalAlign || "middle";
  host.style.marginTop = "0px";
  host.style.marginBottom = "0px";

  // Pixel-exact vertical center lock via getBoundingClientRect
  requestAnimationFrame(() => {
    const sRect = sibling.getBoundingClientRect();
    const hRect = host.getBoundingClientRect();
    if (sRect.height === 0 || hRect.height === 0) return;

    const sCenter = sRect.top + sRect.height / 2;
    const hCenter = hRect.top + hRect.height / 2;
    const diff = sCenter - hCenter;
    if (Math.abs(diff) >= 0.5) {
      host.style.transform = `translateY(${diff.toFixed(1)}px)`;
    } else {
      host.style.transform = "";
    }
  });
}

function injectHeaderImportAll() {
  if (document.querySelector('[data-inknode-injected="import-all"]')) return;

  // 1. Prefer the button whose text matches /^More$/i
  const buttons = Array.from(document.querySelectorAll<HTMLElement>("button, [role='button']"));
  const moreBtn = buttons.find((btn) => {
    const label = (btn.textContent || "").replace(/\s+/g, " ").trim();
    return /^more$/i.test(label) || /^more\s*[▾▼]?$/i.test(label);
  });

  if (moreBtn) {
    const row = moreBtn.closest('[class*="flex" i]') || moreBtn.parentElement;
    if (row?.querySelector('[data-inknode-injected="import-all"]')) return;

    const rectHeight = Math.round(moreBtn.getBoundingClientRect().height);
    const matchedHeight = rectHeight >= 28 && rectHeight <= 48 ? rectHeight : 36;

    const host = document.createElement("div");
    host.setAttribute("data-inknode-injected", "import-all");
    host.setAttribute("data-inknode-import-all", "true");
    host.style.marginLeft = "8px";

    moreBtn.insertAdjacentElement("afterend", host);
    const { root } = createShadowMount(host);
    root.render(<ImportAllButton heightPx={matchedHeight} />);
    alignHostWithSibling(host, moreBtn);
    logDebug(`Injected 'Import All to InkNode' (${matchedHeight}px) next to More button`, moreBtn);
    return;
  }

  // 2. Fallback: find the filter row containing the "Search Blogs" input
  const searchInput = document.querySelector<HTMLInputElement>(
    'input[placeholder*="Search Blogs" i], input[placeholder*="Search blog" i]',
  );
  if (searchInput) {
    const row = searchInput.closest('[class*="flex" i]') || searchInput.parentElement?.parentElement || searchInput.parentElement;
    if (!row || row.querySelector('[data-inknode-injected="import-all"]')) return;

    const host = document.createElement("div");
    host.setAttribute("data-inknode-injected", "import-all");
    host.setAttribute("data-inknode-import-all", "true");
    host.style.marginLeft = "8px";
    host.style.flexShrink = "0";

    row.appendChild(host);
    const { root } = createShadowMount(host);
    root.render(<ImportAllButton heightPx={36} />);
    logDebug("Injected 'Import All to InkNode' into Search Blogs filter row", row);
  }
}

function injectCardPills() {
  const cards = getMasterJiCards();
  let injectedCount = 0;

  for (const cardInfo of cards) {
    const existingPill = cardInfo.footerEl.querySelector<HTMLElement>("[data-inknode-card-pill]");
    const payload = extractCardPayload(cardInfo.cardEl);
    const isSynced = Boolean(getSyncedForAssignment(payload.masterjiAssignmentId, cardInfo.title));

    // Hide "Import to InkNode" on already-submitted cards that aren't drafted in InkNode
    if (cardInfo.isSubmitted && !isSynced) {
      if (existingPill) {
        existingPill.remove();
      }
      continue;
    }

    if (existingPill) {
      continue;
    }

    const host = document.createElement("span");
    host.setAttribute("data-inknode-card-pill", "true");
    host.setAttribute("data-inknode-injected", "card-btn");
    host.style.display = "inline-flex";
    host.style.alignItems = "center";
    host.style.verticalAlign = "middle";
    host.style.marginLeft = "8px";
    host.style.marginRight = "auto";
    host.style.flexShrink = "0";

    // Prevent clicks on the pill host from bubbling into the parent HeroUI <button> card
    const stopPropagation = (ev: Event) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    host.addEventListener("pointerdown", stopPropagation);
    host.addEventListener("mousedown", stopPropagation);
    host.addEventListener("click", stopPropagation);

    // Snap flush left right beside "Submissions: 0"
    cardInfo.submissionsEl.insertAdjacentElement("afterend", host);
    const { root } = createShadowMount(host);
    root.render(<CardImportButton card={cardInfo.cardEl} />);
    alignHostWithSibling(host, cardInfo.submissionsEl);
    injectedCount += 1;
  }

  notifyCardUpdaters();

  if (injectedCount > 0) {
    logDebug(`Injected ${injectedCount} per-card 'Import to InkNode' pill(s) (total cards: ${cards.length})`);
  }
}

function resolveModalRoot(input: HTMLInputElement): Element {
  const semantic = input.closest('[role="dialog"], dialog, .modal, [class*="modal" i]');
  if (semantic) return semantic;

  // Walk up to find a container holding both this input and a Close/Submit button
  let node: Element | null = input.parentElement;
  for (let depth = 0; depth < 10 && node && node !== document.body; depth++) {
    const btns = Array.from(node.querySelectorAll("button"));
    const hasClose = btns.some((b) => /^close$/i.test((b.textContent || "").trim()));
    const hasSubmit = btns.some((b) => /\bsubmit\b/i.test((b.textContent || "").trim()));
    if (hasClose && hasSubmit) {
      return node;
    }
    node = node.parentElement;
  }

  return input.parentElement?.parentElement || document.body;
}

function attemptAutoFillModal(modal: Element, input: HTMLInputElement) {
  if (autoFilledModals.has(modal)) return;
  if (queuedItems.length === 0) return;

  autoFilledModals.add(modal);
  const payload = extractModalPayload(modal);

  // Match by explicit assignmentId, title similarity, or single queued post
  let matched = queuedItems.find(
    (q) => q.masterjiAssignmentId && q.masterjiAssignmentId === payload.masterjiAssignmentId,
  );

  if (!matched) {
    let bestScore = 0;
    for (const q of queuedItems) {
      const score = computeSimilarityScore(payload.title, q.postTitle);
      if (score >= 0.4 && score > bestScore) {
        bestScore = score;
        matched = q;
      }
    }
  }

  if (!matched && queuedItems.length === 1) {
    matched = queuedItems[0];
  }

  if (!matched) return;

  fillReactInput(input, matched.postUrl);
  logDebug("Auto-filled modal URL from InkNode queue:", matched.postUrl);

  // Inject subtle badge below input wrapper
  const wrapper = input.parentElement;
  if (wrapper && !wrapper.parentElement?.querySelector('[data-inknode-injected="autofill-badge"]')) {
    const badgeHost = document.createElement("div");
    badgeHost.setAttribute("data-inknode-injected", "autofill-badge");
    badgeHost.setAttribute("data-inknode-autofill-badge", "true");
    const shadow = badgeHost.attachShadow({ mode: "open" });
    shadow.innerHTML = `<style>${buildShadowCss(getHostFont())}</style><span class="badge-autofill">Auto-filled from InkNode ✓</span>`;
    wrapper.insertAdjacentElement("afterend", badgeHost);
  }

  // Mark consumed in Neon
  const consumedId = matched.id;
  queuedItems = queuedItems.filter((item) => item.id !== consumedId);
  void bridgeApi.consumeQueueItem(consumedId, {
    status: "FILLED",
    masterjiAssignmentId: payload.masterjiAssignmentId,
  });
}

function injectModalControls() {
  const inputs = document.querySelectorAll<HTMLInputElement>(
    'input[placeholder*="Enter blog url" i], input[placeholder*="blog url" i], input[placeholder*="Enter blog" i]',
  );

  for (const input of inputs) {
    const modal = resolveModalRoot(input);

    // 1. Inject "✦ Get from InkNode" inside right edge of input wrapper
    if (input.parentElement && !input.parentElement.querySelector('[data-inknode-injected="picker"]')) {
      const wrapper = input.parentElement;
      const computedPos = window.getComputedStyle(wrapper).position;
      if (computedPos === "static") {
        wrapper.style.position = "relative";
      }

      // Ensure input text doesn't collide with right-edge pill
      const currentPad = parseFloat(window.getComputedStyle(input).paddingRight || "0");
      if (currentPad < 155) {
        input.style.paddingRight = "155px";
      }

      const host = document.createElement("div");
      host.setAttribute("data-inknode-injected", "picker");
      host.setAttribute("data-inknode-picker-host", "true");
      host.style.position = "absolute";
      host.style.right = "0px";
      host.style.bottom = "10px";
      host.style.zIndex = "30";

      wrapper.appendChild(host);
      const { root } = createShadowMount(host);
      root.render(<GetFromInknodeControl modal={modal} input={input} />);
      // Vertically center the pill relative to the input itself so it never overlaps the underline
      requestAnimationFrame(() => {
        const wRect = wrapper.getBoundingClientRect();
        const iRect = input.getBoundingClientRect();
        const hRect = host.getBoundingClientRect();
        if (iRect.height > 0 && hRect.height > 0) {
          const centerOffsetFromBottom = wRect.bottom - (iRect.top + iRect.height / 2) - hRect.height / 2;
          host.style.bottom = `${Math.max(8, Math.round(centerOffsetFromBottom))}px`;
        }
      });
      logDebug("Injected '✦ Get from InkNode' pill inside blog URL input", input);
    }

    // 2. Inject "Import from InkNode" left of Close button in modal footer
    if (modal !== document.body && !modal.querySelector('[data-inknode-injected="modal-import"]')) {
      const closeBtn = Array.from(modal.querySelectorAll("button")).find((b) =>
        /^close$/i.test((b.textContent || "").trim()),
      );
      if (closeBtn) {
        const rectHeight = Math.round(closeBtn.getBoundingClientRect().height);
        const matchedHeight = rectHeight >= 28 && rectHeight <= 48 ? rectHeight : 36;

        const host = document.createElement("div");
        host.setAttribute("data-inknode-injected", "modal-import");
        host.setAttribute("data-inknode-modal-import", "true");
        host.style.marginRight = "8px";

        closeBtn.insertAdjacentElement("beforebegin", host);
        const { root } = createShadowMount(host);
        root.render(<ModalImportPromptButton modal={modal} heightPx={matchedHeight} />);
        alignHostWithSibling(host, closeBtn);
        logDebug(`Injected 'Open Draft / Import to InkNode' (${matchedHeight}px) next to Close button`, closeBtn);
      }
    }

    // 3. Auto-fill from Neon queue if available
    attemptAutoFillModal(modal, input);
  }
}

let scanScheduled = false;
function scheduleScan() {
  if (scanScheduled) return;
  scanScheduled = true;
  window.requestAnimationFrame(() => {
    scanScheduled = false;
    injectHeaderImportAll();
    injectCardPills();
    injectModalControls();
  });
}

let burstTimer: number | null = null;
function scheduleBurstScan() {
  if (burstTimer !== null) {
    window.clearInterval(burstTimer);
  }
  let ticks = 0;
  scheduleScan();
  // 400ms polling loop for 6s (15 ticks)
  burstTimer = window.setInterval(() => {
    ticks += 1;
    scheduleScan();
    if (ticks >= 15 && burstTimer !== null) {
      window.clearInterval(burstTimer);
      burstTimer = null;
    }
  }, 400);
}

function installRouteHooks() {
  const origPushState = history.pushState.bind(history);
  history.pushState = function patchedPushState(...args) {
    origPushState(...args);
    logDebug("SPA pushState navigation detected:", window.location.pathname);
    scheduleBurstScan();
  };

  const origReplaceState = history.replaceState.bind(history);
  history.replaceState = function patchedReplaceState(...args) {
    origReplaceState(...args);
    scheduleBurstScan();
  };

  window.addEventListener("popstate", () => {
    logDebug("SPA popstate navigation detected:", window.location.pathname);
    scheduleBurstScan();
  });
}

// Initial boot
logDebug("Content script mounted on", window.location.href);
void refreshSyncState();
installRouteHooks();
scheduleBurstScan();

window.addEventListener("inknode:masterji-cache-updated", () => {
  notifyCardUpdaters();
});
window.addEventListener("inknode:blogs-captured", () => {
  notifyCardUpdaters();
  scheduleScan();
});
window.addEventListener("message", (event: MessageEvent) => {
  if (event.source !== window) return;
  const data = event.data as {
    source?: string;
    type?: string;
    items?: CachedMasterjiBlog[];
  } | null;
  if (
    !data ||
    data.source !== "inknode-masterji-interceptor" ||
    data.type !== "BLOGS_CAPTURED"
  ) {
    return;
  }
  if (Array.isArray(data.items) && data.items.length > 0) {
    for (const item of data.items) {
      if (item && typeof item === "object" && item.id) {
        mergeCapturedEntry(liveCapturedBlogs, item);
      }
    }
    notifyCardUpdaters();
    scheduleScan();
  }
});

// React instantaneously when user signs in/out of InkNode in another tab
if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener(
    (message: { type?: string; authenticated?: boolean }) => {
      if (message?.type !== "INKNODE_AUTH_CHANGED") return;
      logDebug("Auth state changed:", message.authenticated ? "signed in" : "signed out");
      if (message.authenticated) {
        void refreshSyncState();
      } else {
        syncedMap.clear();
        queuedItems = [];
        notifyCardUpdaters();
      }
    },
  );
}

let debounceTimer: number | null = null;
const observer = new MutationObserver(() => {
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
  }
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null;
    scheduleScan();
  }, 150);
});

if (document.body) {
  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });
} else {
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
}

// 500ms fallback interval for delayed hydration / SPA route renders
window.setInterval(() => {
  scheduleScan();
}, 500);

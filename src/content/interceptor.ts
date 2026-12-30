/**
 * MAIN-world passive fetch/XHR interceptor for masterji.co.
 * Captures JSON responses from `/blogs` API endpoints into
 * `window.__INKNODE_MASTERJI_CACHE__` so guidelines and Diagram Ideas
 * are available from the outer card grid without opening modals.
 */

type SuggestionEntry = string | { text: string; subItems?: string[] };

interface CachedEntry {
  id: string;
  title: string;
  cohort?: string | null;
  categoryTag?: string | null;
  dueDate?: string | null;
  guidelinesText?: string;
  topicsToCover?: string[];
  suggestions?: SuggestionEntry[];
  diagramIdeas?: string[];
  raw?: unknown;
}

export {};

declare global {
  interface Window {
    __INKNODE_MASTERJI_CACHE__?: Record<string, CachedEntry>;
    __INKNODE_CAPTURED_BLOGS__?: CachedEntry[];
  }
}

(function installMasterjiInterceptor() {
  if (!window.__INKNODE_MASTERJI_CACHE__) {
    window.__INKNODE_MASTERJI_CACHE__ = {};
  }

  function extractStrings(value: unknown): string[] {
    if (!value) return [];
    if (Array.isArray(value)) {
      return value
        .map((v) => (typeof v === "string" ? v.trim() : typeof v === "object" && v && "title" in v ? String((v as { title?: unknown }).title ?? "").trim() : ""))
        .filter(Boolean);
    }
    if (typeof value === "string") {
      return value
        .split(/\r?\n/)
        .map((line) => line.replace(/^[-*•\d.)\s]+/, "").trim())
        .filter(Boolean);
    }
    return [];
  }

  function extractSuggestions(value: unknown): SuggestionEntry[] {
    if (!value) return [];
    if (Array.isArray(value)) {
      const out: SuggestionEntry[] = [];
      for (const item of value) {
        if (typeof item === "string" && item.trim()) {
          out.push(item.trim());
        } else if (item && typeof item === "object") {
          const rec = item as Record<string, unknown>;
          const text = String(rec.text ?? rec.title ?? rec.name ?? rec.label ?? "").trim();
          const subItems = extractStrings(rec.subItems ?? rec.children ?? rec.examples ?? rec.items);
          if (text) {
            out.push(subItems.length > 0 ? { text, subItems } : text);
          }
        }
      }
      return out;
    }
    if (typeof value === "string") {
      return extractStrings(value);
    }
    return [];
  }

  function normalizeItem(raw: unknown): CachedEntry | null {
    if (!raw || typeof raw !== "object") return null;
    const obj = raw as Record<string, unknown>;

    const id = String(obj.id ?? obj._id ?? obj.assignmentId ?? obj.slug ?? "").trim();
    const title = String(obj.title ?? obj.name ?? obj.heading ?? "").trim();
    if (!id && !title) return null;

    const guidelinesRaw =
      obj.guidelines ??
      obj.guidelinesText ??
      obj.instructions ??
      obj.description ??
      obj.prompt ??
      obj.content ??
      "";

    const guidelinesText =
      typeof guidelinesRaw === "string"
        ? guidelinesRaw.trim()
        : Array.isArray(guidelinesRaw)
          ? guidelinesRaw.map(String).join("\n")
          : "";

    const topicsToCover = extractStrings(
      obj.topicsToCover ?? obj.topics_to_cover ?? obj.topics ?? obj.keyTopics,
    );

    const suggestions = extractSuggestions(
      obj.suggestions ?? obj.writingSuggestions ?? obj.tips ?? obj.outlineSuggestions,
    );

    const diagramIdeas = extractStrings(
      obj.diagramIdeas ?? obj.diagram_ideas ?? obj.diagrams ?? obj.visualIdeas,
    );

    const categoryTag =
      typeof obj.category === "string"
        ? obj.category
        : typeof obj.categoryTag === "string"
          ? obj.categoryTag
          : typeof obj.topic === "string"
            ? obj.topic
            : Array.isArray(obj.tags) && typeof obj.tags[0] === "string"
              ? obj.tags[0]
              : obj.category && typeof obj.category === "object" && "name" in obj.category
                ? String((obj.category as { name?: unknown }).name ?? "")
                : null;

    const cohort =
      typeof obj.cohort === "string"
        ? obj.cohort
        : typeof obj.cohortName === "string"
          ? obj.cohortName
          : obj.cohort && typeof obj.cohort === "object" && "name" in obj.cohort
            ? String((obj.cohort as { name?: unknown }).name ?? "")
            : null;

    const dueDate =
      typeof obj.dueDate === "string"
        ? obj.dueDate
        : typeof obj.deadline === "string"
          ? obj.deadline
          : typeof obj.due_date === "string"
            ? obj.due_date
            : null;

    const key = id || title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 64);

    return {
      id: key,
      title: title || key,
      cohort,
      categoryTag: categoryTag?.trim() || null,
      dueDate,
      guidelinesText,
      topicsToCover,
      suggestions,
      diagramIdeas,
      raw: obj,
    };
  }

  function ingestPayload(url: string, data: unknown) {
    if (!/\/blogs?\b/i.test(url)) return;
    const cache = window.__INKNODE_MASTERJI_CACHE__ ?? (window.__INKNODE_MASTERJI_CACHE__ = {});

    const candidates: unknown[] = [];
    if (Array.isArray(data)) {
      candidates.push(...data);
    } else if (data && typeof data === "object") {
      const obj = data as Record<string, unknown>;
      if (Array.isArray(obj.data)) candidates.push(...obj.data);
      else if (Array.isArray(obj.blogs)) candidates.push(...obj.blogs);
      else if (Array.isArray(obj.assignments)) candidates.push(...obj.assignments);
      else if (Array.isArray(obj.items)) candidates.push(...obj.items);
      else if (obj.data && typeof obj.data === "object") candidates.push(obj.data);
      else candidates.push(obj);
    }

    let updated = false;
    const capturedList: CachedEntry[] = [];
    for (const item of candidates) {
      const normalized = normalizeItem(item);
      if (normalized) {
        cache[normalized.id] = normalized;
        // Also index by lowercase title for DOM card matching
        if (normalized.title) {
          cache[`title:${normalized.title.toLowerCase().trim()}`] = normalized;
        }
        capturedList.push(normalized);
        updated = true;
      }
    }

    if (updated) {
      // Merge with previously captured blogs so pagination/tabs accumulate cleanly
      const prev = Array.isArray(window.__INKNODE_CAPTURED_BLOGS__)
        ? window.__INKNODE_CAPTURED_BLOGS__
        : [];
      const mergedMap = new Map<string, CachedEntry>();
      for (const entry of prev) mergedMap.set(entry.id, entry);
      for (const entry of capturedList) mergedMap.set(entry.id, entry);
      const merged = Array.from(mergedMap.values());
      window.__INKNODE_CAPTURED_BLOGS__ = merged;

      try {
        sessionStorage.setItem("inknode:captured_blogs", JSON.stringify(merged));
      } catch {
        // Ignore storage quota errors
      }

      window.dispatchEvent(
        new CustomEvent("inknode:blogs-captured", { detail: merged }),
      );
      window.dispatchEvent(
        new CustomEvent("inknode:masterji-cache-updated", {
          detail: { count: Object.keys(cache).length },
        }),
      );
    }
  }

  // Intercept window.fetch
  const originalFetch = window.fetch.bind(window);
  window.fetch = async function patchedFetch(input: RequestInfo | URL, init?: RequestInit) {
    const response = await originalFetch(input, init);
    try {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (/\/blogs?\b/i.test(url)) {
        const clone = response.clone();
        const contentType = clone.headers.get("content-type") ?? "";
        if (contentType.includes("application/json")) {
          clone
            .json()
            .then((json) => ingestPayload(url, json))
            .catch(() => {});
        }
      }
    } catch {
      // Never break host requests
    }
    return response;
  };

  // Intercept XMLHttpRequest
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function patchedOpen(
    method: string,
    url: string | URL,
    async?: boolean,
    username?: string | null,
    password?: string | null,
  ) {
    (this as XMLHttpRequest & { __inknodeUrl?: string }).__inknodeUrl = String(url);
    return originalOpen.call(this, method, url, async ?? true, username, password);
  };

  XMLHttpRequest.prototype.send = function patchedSend(body?: Document | XMLHttpRequestBodyInit | null) {
    const xhr = this as XMLHttpRequest & { __inknodeUrl?: string };
    const url = xhr.__inknodeUrl ?? "";
    if (/\/blogs?\b/i.test(url)) {
      xhr.addEventListener("load", () => {
        try {
          if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
            const json = JSON.parse(xhr.responseText);
            ingestPayload(url, json);
          }
        } catch {
          // Ignore non-JSON responses
        }
      });
    }
    return originalSend.call(this, body);
  };
})();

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
  submissionsCount?: number;
  isSubmitted?: boolean;
  guidelinesText?: string;
  topicsToCover?: string[];
  suggestions?: SuggestionEntry[];
  diagramIdeas?: string[];
  raw?: unknown;
}

interface CapturedBlogsRequest {
  url: string;
  method: string;
  headers?: Record<string, string>;
  capturedAt: string;
}

export {};

declare global {
  interface Window {
    __INKNODE_MASTERJI_CACHE__?: Record<string, CachedEntry>;
    __INKNODE_CAPTURED_BLOGS__?: CachedEntry[];
    __INKNODE_LAST_BLOGS_REQUEST__?: CapturedBlogsRequest;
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

    const rawSubmissionsCount =
      typeof obj.submissionsCount === "number"
        ? obj.submissionsCount
        : typeof obj.submissionCount === "number"
          ? obj.submissionCount
          : typeof obj.submissions_count === "number"
            ? obj.submissions_count
            : typeof obj.totalSubmissions === "number"
              ? obj.totalSubmissions
              : Array.isArray(obj.submissions)
                ? obj.submissions.length
                : typeof obj.submissions === "number"
                  ? obj.submissions
                  : 0;

    const statusStr = typeof obj.status === "string" ? obj.status.toLowerCase() : "";
    const isSubmitted =
      rawSubmissionsCount > 0 ||
      obj.isSubmitted === true ||
      obj.submitted === true ||
      obj.hasSubmitted === true ||
      statusStr === "submitted";

    const key = id || title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 64);

    return {
      id: key,
      title: title || key,
      cohort,
      categoryTag: categoryTag?.trim() || null,
      dueDate,
      submissionsCount: rawSubmissionsCount,
      isSubmitted,
      guidelinesText,
      topicsToCover,
      suggestions,
      diagramIdeas,
      raw: obj,
    };
  }

  function isBlogEndpointUrl(url: string): boolean {
    return /\/(?:blogs?|assignments?|blog-assignments?)\b/i.test(url);
  }

  function extractCandidateItems(data: unknown): unknown[] {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== "object") return [];
    const obj = data as Record<string, unknown>;
    const directArrays = [
      obj.data,
      obj.blogs,
      obj.assignments,
      obj.items,
      obj.results,
      obj.docs,
      obj.records,
    ];
    for (const candidate of directArrays) {
      if (Array.isArray(candidate)) return candidate;
    }
    if (obj.data && typeof obj.data === "object") {
      const nested = obj.data as Record<string, unknown>;
      const nestedArrays = [
        nested.data,
        nested.blogs,
        nested.assignments,
        nested.items,
        nested.results,
        nested.docs,
        nested.records,
      ];
      for (const candidate of nestedArrays) {
        if (Array.isArray(candidate)) return candidate;
      }
      return [obj.data];
    }
    return [obj];
  }

  function ingestPayload(url: string, data: unknown) {
    if (!isBlogEndpointUrl(url)) return;
    const cache = window.__INKNODE_MASTERJI_CACHE__ ?? (window.__INKNODE_MASTERJI_CACHE__ = {});

    const candidates = extractCandidateItems(data);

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
      // Accumulate & deduplicate across paginated fetches by id OR normalized title
      let prev: CachedEntry[] = Array.isArray(window.__INKNODE_CAPTURED_BLOGS__)
        ? window.__INKNODE_CAPTURED_BLOGS__
        : [];
      if (prev.length === 0) {
        try {
          const saved = sessionStorage.getItem("inknode:captured_blogs");
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) prev = parsed as CachedEntry[];
          }
        } catch {
          // Ignore storage read errors
        }
      }

      const normTitle = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();
      const mergedMap = new Map<string, CachedEntry>();
      const titleToKey = new Map<string, string>();

      const upsert = (entry: CachedEntry) => {
        const tk = entry.title ? normTitle(entry.title) : "";
        const existingKey = mergedMap.has(entry.id)
          ? entry.id
          : tk && titleToKey.has(tk)
            ? titleToKey.get(tk)!
            : entry.id;
        const prevEntry = mergedMap.get(existingKey);
        const combined: CachedEntry = prevEntry
          ? {
              ...prevEntry,
              ...entry,
              submissionsCount: Math.max(
                prevEntry.submissionsCount ?? 0,
                entry.submissionsCount ?? 0,
              ),
              isSubmitted: Boolean(prevEntry.isSubmitted || entry.isSubmitted),
              guidelinesText: entry.guidelinesText || prevEntry.guidelinesText,
              topicsToCover:
                entry.topicsToCover && entry.topicsToCover.length > 0
                  ? entry.topicsToCover
                  : prevEntry.topicsToCover,
              suggestions:
                entry.suggestions && entry.suggestions.length > 0
                  ? entry.suggestions
                  : prevEntry.suggestions,
              diagramIdeas:
                entry.diagramIdeas && entry.diagramIdeas.length > 0
                  ? entry.diagramIdeas
                  : prevEntry.diagramIdeas,
            }
          : entry;
        mergedMap.set(existingKey, combined);
        if (tk) titleToKey.set(tk, existingKey);
      };

      for (const entry of prev) upsert(entry);
      for (const entry of capturedList) upsert(entry);
      const merged = Array.from(mergedMap.values());
      window.__INKNODE_CAPTURED_BLOGS__ = merged;

      try {
        sessionStorage.setItem("inknode:captured_blogs", JSON.stringify(merged));
      } catch {
        // Ignore storage quota errors
      }

      // Forward clone-safe entries to the ISOLATED content script via postMessage
      try {
        const cloneSafe = merged.map(({ raw: _raw, ...rest }) => rest);
        window.postMessage(
          {
            source: "inknode-masterji-interceptor",
            type: "BLOGS_CAPTURED",
            url,
            items: cloneSafe,
          },
          "*",
        );
      } catch {
        // Never break host page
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

  function recordBlogsRequest(url: string, init?: RequestInit) {
    try {
      const headersObj: Record<string, string> = {};
      if (init?.headers) {
        const h = new Headers(init.headers);
        h.forEach((value, key) => {
          // Avoid logging sensitive cookie values into sessionStorage
          if (key.toLowerCase() !== "cookie") {
            headersObj[key] = value;
          }
        });
      }
      const reqMeta: CapturedBlogsRequest = {
        url,
        method: (init?.method || "GET").toUpperCase(),
        headers: headersObj,
        capturedAt: new Date().toISOString(),
      };
      window.__INKNODE_LAST_BLOGS_REQUEST__ = reqMeta;
      sessionStorage.setItem("inknode:last_blogs_request", JSON.stringify(reqMeta));
    } catch {
      // Never break host requests
    }
  }

  // Intercept window.fetch
  const originalFetch = window.fetch.bind(window);
  window.fetch = async function patchedFetch(input: RequestInfo | URL, init?: RequestInit) {
    const response = await originalFetch(input, init);
    try {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (isBlogEndpointUrl(url)) {
        recordBlogsRequest(url, init);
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
    if (isBlogEndpointUrl(url)) {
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

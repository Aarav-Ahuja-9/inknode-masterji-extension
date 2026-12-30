import type { PublishedPost } from "./types";

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "but",
  "in",
  "on",
  "at",
  "to",
  "for",
  "of",
  "with",
  "by",
  "from",
  "how",
  "what",
  "why",
  "when",
  "using",
  "guide",
  "blog",
  "post",
  "write",
  "about",
  "build",
  "building",
  "understanding",
  "into",
  "your",
  "this",
  "that",
  "is",
  "are",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

export function computeSimilarityScore(query: string, candidateTitle: string, tags: string[] = []): number {
  const normalizedQuery = query.toLowerCase().trim();
  const normalizedTitle = candidateTitle.toLowerCase().trim();

  if (!normalizedQuery || !normalizedTitle) return 0;
  if (normalizedQuery === normalizedTitle) return 1.0;
  if (normalizedTitle.includes(normalizedQuery) || normalizedQuery.includes(normalizedTitle)) {
    return 0.9;
  }

  const queryTokens = tokenize(normalizedQuery);
  const titleTokens = tokenize(normalizedTitle);
  const tagTokens = tags.flatMap((t) => tokenize(t));

  if (queryTokens.length === 0) return 0;

  const titleSet = new Set(titleTokens);
  const tagSet = new Set(tagTokens);
  let matched = 0;

  for (const qt of queryTokens) {
    if (titleSet.has(qt)) {
      matched += 1.0;
    } else if (titleTokens.some((tt) => tt.startsWith(qt) || qt.startsWith(tt))) {
      matched += 0.65;
    } else if (tagSet.has(qt)) {
      matched += 0.45;
    }
  }

  return Math.min(0.95, matched / queryTokens.length);
}

export interface RankedPost extends PublishedPost {
  score: number;
  isBestMatch: boolean;
}

export function rankPostsByTitle(posts: PublishedPost[], assignmentTitle: string): RankedPost[] {
  const scored = posts
    .map((post) => ({
      ...post,
      score: computeSimilarityScore(assignmentTitle, post.title, post.tags),
      isBestMatch: false,
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const dateA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const dateB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return dateB - dateA;
    });

  if (scored.length > 0 && scored[0].score >= 0.25) {
    scored[0].isBestMatch = true;
  }

  return scored;
}

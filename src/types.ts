export type SuggestionItem =
  | string
  | {
      text: string;
      subItems?: string[];
    };

export interface MasterjiAssignmentPayload {
  masterjiAssignmentId: string;
  source?: "masterji";
  externalId?: string;
  batchName?: string | null;
  title: string;
  cohort?: string | null;
  categoryTag?: string | null;
  dueDate?: string | null;
  guidelinesText?: string;
  topicsToCover?: string[];
  suggestions?: SuggestionItem[];
  diagramIdeas?: string[];
}

export interface SyncedAssignment {
  masterjiAssignmentId: string;
  title: string;
  status: "IMPORTED" | "DRAFTING" | "SUBMITTED";
  inknodePostId: string;
  draftUrl: string;
  cohort?: string | null;
  dueDate?: string | null;
}

export interface InknodeUserProfile {
  id: string;
  inknodeUserId: string;
  email: string;
  name: string | null;
  handle: string | null;
  image: string | null;
  customDomain: string | null;
  publicationName: string | null;
  publicationUrl: string;
}

export interface MeResponse {
  user: InknodeUserProfile;
  queuedCount: number;
  syncedCount: number;
}

export interface PublishedPost {
  id: string;
  title: string;
  slug: string;
  tags: string[];
  publishedAt: string | null;
  url: string;
}

export interface QueuedSubmissionItem {
  id: string;
  inknodeUserId: string;
  inknodePostId: string;
  postTitle: string;
  postUrl: string;
  masterjiAssignmentId: string | null;
  status: "QUEUED" | "FILLED" | "SUBMITTED";
  queuedAt: string;
  filledAt: string | null;
}

export interface ImportBatchResponse {
  importedCount: number;
  skippedCount: number;
  created: Array<{
    masterjiAssignmentId: string;
    inknodePostId: string;
    title: string;
    draftUrl: string;
    status: string;
  }>;
  skipped: Array<{
    masterjiAssignmentId: string;
    inknodePostId: string;
    title: string;
    draftUrl: string;
    status: string;
    reason: string;
  }>;
}

export interface CachedMasterjiBlog {
  id: string;
  title: string;
  cohort?: string | null;
  categoryTag?: string | null;
  dueDate?: string | null;
  submissionsCount?: number;
  isSubmitted?: boolean;
  guidelinesText?: string;
  topicsToCover?: string[];
  suggestions?: SuggestionItem[];
  diagramIdeas?: string[];
  raw?: unknown;
}

export type BridgeMessage =
  | { type: "API_REQUEST"; path: string; method?: string; body?: unknown }
  | { type: "GET_SETTINGS" }
  | { type: "SAVE_SETTINGS"; backendUrl: string }
  | { type: "OPEN_TAB"; url: string }
  | { type: "SWITCH_ACCOUNT" };

export interface BridgeResponse<T = unknown> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  retryable?: boolean;
}

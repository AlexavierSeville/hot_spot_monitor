export type SourceType = "web" | "twitter" | "trusted";

export type Monitor = {
  id: string;
  keyword: string;
  scope: string;
  sources: SourceType[];
  enabled: boolean;
  browserNotifications: boolean;
  emailNotifications: boolean;
  threshold: number;
  createdAt: string;
  updatedAt: string;
};

export type Candidate = {
  id: string;
  monitorId: string;
  sourceType: SourceType;
  sourceName: string;
  externalId?: string;
  url: string;
  title: string;
  content: string;
  author?: string;
  publishedAt?: string;
  discoveredAt: string;
  metrics?: Record<string, unknown>;
  dedupeKey: string;
};

export type Judgement = {
  id: string;
  candidateId: string;
  relevanceScore: number;
  hotnessScore: number;
  credibilityScore: number;
  fakeRiskScore: number;
  shouldNotify: boolean;
  reason: string;
  contentAngle: string;
  tags: string[];
  raw: unknown;
  createdAt: string;
};

export type Alert = {
  id: string;
  monitorId: string;
  candidateId: string;
  judgementId: string;
  title: string;
  summary: string;
  url: string;
  status: "unread" | "read";
  createdAt: string;
  sourceType?: SourceType;
  sourceName?: string;
  author?: string;
  publishedAt?: string;
  monitorKeyword?: string;
  monitorScope?: string;
  relevanceScore?: number;
  hotnessScore?: number;
  credibilityScore?: number;
  fakeRiskScore?: number;
  reason?: string;
  contentAngle?: string;
  tags?: string[];
};

export type SourceRunResult = {
  sourceType: SourceType;
  sourceName: string;
  candidates: Omit<Candidate, "id" | "monitorId" | "discoveredAt" | "dedupeKey">[];
  error?: string;
};

export type RunMonitorResult = {
  monitorId: string;
  collected: number;
  inserted: number;
  judged: number;
  alerted: number;
  sourceErrors: string[];
};

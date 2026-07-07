export type SourceType = "web" | "twitter" | "trusted";

export type OpenRouterModel =
  | "deepseek/deepseek-v4-flash"
  | "anthropic/claude-opus-4.8"
  | "deepseek/deepseek-v4-pro"
  | "z-ai/glm-5.2";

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

export type Settings = {
  config: {
    hasOpenRouterKey: boolean;
    hasOpenRouterModel: boolean;
    hasTwitterApiKey: boolean;
    hasSmtp: boolean;
    checkIntervalMinutes: number;
  };
  services: {
    openRouterReady: boolean;
    emailReady: boolean;
    sseClients: number;
    openRouterModel: OpenRouterModel;
    defaultOpenRouterModel: OpenRouterModel;
    openRouterModels: Array<{ id: OpenRouterModel; label: string }>;
    emailSettings: EmailSettings;
  };
};

export type EmailSettings = {
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  hasSmtpPass: boolean;
  mailFrom: string;
  mailTo: string;
};

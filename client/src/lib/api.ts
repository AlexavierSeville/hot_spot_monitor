import type { Alert, EmailSettings, Monitor, OpenRouterModel, Settings, SourceType } from "../types";

export type RunMonitorResult = {
  monitorId: string;
  collected: number;
  inserted: number;
  judged: number;
  alerted: number;
  sourceErrors: string[];
};

export type RunAllResult = {
  skipped?: boolean;
  reason?: string;
  results?: RunMonitorResult[];
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers
    }
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export const api = {
  listMonitors() {
    return request<{ monitors: Monitor[] }>("/api/monitors");
  },

  createMonitor(input: {
    keyword: string;
    scope: string;
    sources: SourceType[];
    browserNotifications: boolean;
    emailNotifications: boolean;
    threshold: number;
  }) {
    return request<{ monitor: Monitor }>("/api/monitors", {
      method: "POST",
      body: JSON.stringify(input)
    });
  },

  updateMonitor(id: string, input: Partial<Monitor>) {
    return request<{ monitor: Monitor }>(`/api/monitors/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input)
    });
  },

  deleteMonitor(id: string) {
    return fetch(`/api/monitors/${id}`, { method: "DELETE" });
  },

  runMonitor(id: string) {
    return request<{ result: RunMonitorResult }>(`/api/monitors/${id}/run`, { method: "POST" });
  },

  runAll() {
    return request<RunAllResult>("/api/runs/run-all", { method: "POST" });
  },

  sendTestAlert(monitorId?: string) {
    return request<{ alert: Alert }>("/api/runs/test-alert", {
      method: "POST",
      body: JSON.stringify({ monitorId })
    });
  },

  listAlerts() {
    return request<{ alerts: Alert[] }>("/api/alerts");
  },

  markAlertRead(id: string) {
    return request<{ ok: true }>(`/api/alerts/${id}/read`, { method: "PATCH" });
  },

  getSettings() {
    return request<Settings>("/api/settings");
  },

  updateOpenRouterModel(model: string) {
    return request<{ model: OpenRouterModel; openRouterReady: boolean }>("/api/settings/openrouter-model", {
      method: "PATCH",
      body: JSON.stringify({ model })
    });
  },

  updateEmailSettings(input: Partial<EmailSettings> & { smtpPass?: string }) {
    return request<{ emailSettings: EmailSettings; emailReady: boolean }>("/api/settings/email", {
      method: "PATCH",
      body: JSON.stringify(input)
    });
  },

  testEmail() {
    return request<{ ok: boolean; error?: string }>("/api/settings/test-email", { method: "POST" });
  },

  getSourcesHealth() {
    return request<{
      sources: Array<{ id: SourceType; name: string; ready: boolean; note: string }>;
    }>("/api/sources/health");
  }
};

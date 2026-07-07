import {
  Activity,
  Bell,
  BellRing,
  Bot,
  CheckCircle2,
  CircleDot,
  Mail,
  Play,
  Plus,
  Radio,
  Radar,
  RefreshCw,
  Save,
  Trash2,
  XCircle
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useBrowserNotifications } from "./hooks/useBrowserNotifications";
import { useEventStream } from "./hooks/useEventStream";
import { api } from "./lib/api";
import type { Alert, Monitor, Settings, SourceType } from "./types";

const sourceOptions: Array<{ id: SourceType; label: string }> = [
  { id: "web", label: "网页搜索" },
  { id: "twitter", label: "X/Twitter" },
  { id: "trusted", label: "可信源" }
];

function formatTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date(value));
}

export function App() {
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [sourcesHealth, setSourcesHealth] = useState<Array<{ id: SourceType; name: string; ready: boolean; note: string }>>([]);
  const [keyword, setKeyword] = useState("AI 编程");
  const [scope, setScope] = useState("大模型更新 OR coding agent");
  const [sources, setSources] = useState<SourceType[]>(["web", "twitter", "trusted"]);
  const [threshold, setThreshold] = useState(70);
  const [browserNotifications, setBrowserNotifications] = useState(true);
  const [emailNotifications, setEmailNotifications] = useState(false);
  const [openRouterModel, setOpenRouterModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("待命");
  const [error, setError] = useState("");
  const { permission, requestPermission, notify } = useBrowserNotifications();

  const load = useCallback(async () => {
    const [monitorData, alertData, settingsData, sourceData] = await Promise.all([
      api.listMonitors(),
      api.listAlerts(),
      api.getSettings(),
      api.getSourcesHealth()
    ]);
    setMonitors(monitorData.monitors);
    setAlerts(alertData.alerts);
    setSettings(settingsData);
    setOpenRouterModel(settingsData.services.openRouterModel || "");
    setSourcesHealth(sourceData.sources);
  }, []);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [load]);

  const handleAlert = useCallback(
    (alert: Alert) => {
      setAlerts((current) => [alert, ...current.filter((item) => item.id !== alert.id)]);
      notify(alert);
    },
    [notify]
  );

  const handleRunStatus = useCallback((payload: unknown) => {
    if (typeof payload === "object" && payload && "status" in payload) {
      setStatus(String((payload as { status: unknown }).status));
    }
  }, []);

  useEventStream({ onAlert: handleAlert, onRunStatus: handleRunStatus });

  const unreadCount = alerts.filter((alert) => alert.status === "unread").length;
  const readySources = sourcesHealth.filter((source) => source.ready).length;
  const signalScore = useMemo(() => {
    const sourceScore = sourcesHealth.length ? Math.round((readySources / sourcesHealth.length) * 40) : 0;
    const monitorScore = Math.min(30, monitors.length * 10);
    const alertScore = Math.min(30, alerts.length * 6);
    return sourceScore + monitorScore + alertScore;
  }, [alerts.length, monitors.length, readySources, sourcesHealth.length]);

  async function createMonitor() {
    setBusy(true);
    setError("");
    try {
      const result = await api.createMonitor({
        keyword,
        scope,
        sources,
        threshold,
        browserNotifications,
        emailNotifications
      });
      setMonitors((current) => [result.monitor, ...current]);
      setStatus("monitor_created");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function runMonitor(id: string) {
    setBusy(true);
    setError("");
    setStatus("running");
    try {
      await api.runMonitor(id);
      await load();
      setStatus("finished");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStatus("failed");
    } finally {
      setBusy(false);
    }
  }

  async function saveOpenRouterModel() {
    setBusy(true);
    setError("");
    try {
      const result = await api.updateOpenRouterModel(openRouterModel);
      setOpenRouterModel(result.model);
      setSettings((current) =>
        current
          ? {
              ...current,
              config: {
                ...current.config,
                hasOpenRouterModel: Boolean(result.model)
              },
              services: {
                ...current.services,
                openRouterModel: result.model,
                openRouterReady: result.openRouterReady
              }
            }
          : current
      );
      setStatus("model_saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function sendTestAlert() {
    setBusy(true);
    setError("");
    try {
      const result = await api.sendTestAlert(monitors[0]?.id);
      setAlerts((current) => [result.alert, ...current.filter((alert) => alert.id !== result.alert.id)]);
      notify(result.alert);
      setStatus("test_alert_sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function deleteMonitor(id: string) {
    setBusy(true);
    try {
      await api.deleteMonitor(id);
      setMonitors((current) => current.filter((monitor) => monitor.id !== id));
    } finally {
      setBusy(false);
    }
  }

  function toggleSource(source: SourceType) {
    setSources((current) =>
      current.includes(source) ? current.filter((item) => item !== source) : [...current, source]
    );
  }

  return (
    <main className="signal-grid min-h-dvh bg-[var(--paper)] text-[var(--ink)]">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <header className="grid gap-4 border-2 border-[var(--ink)] bg-[var(--ink)] p-3 text-white hard-shadow lg:grid-cols-[1.2fr_0.8fr]">
          <div className="flex min-w-0 flex-col justify-between gap-5 border border-white/15 p-4">
            <div className="flex flex-wrap items-center gap-2 text-sm text-white/70">
              <Radar aria-hidden="true" size={18} />
              <span>HOT SPOT MONITOR</span>
              <span className="rounded-sm bg-[var(--acid)] px-2 py-0.5 font-semibold text-[var(--ink)]">
                {settings?.config.checkIntervalMinutes ?? 60}m loop
              </span>
            </div>
            <div>
              <h1 className="max-w-3xl text-3xl font-black leading-tight sm:text-5xl">
                AI 情报雷达
              </h1>
              <div className="ticker mt-4 overflow-hidden border-y border-white/20 py-2 text-sm text-white/75">
                <div className="whitespace-nowrap">
                  关键词监控 / 多源交叉 / OpenRouter 判定 / 浏览器实时推送 / SMTP 邮件通知
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Metric label="信号强度" value={`${signalScore}`} tone="acid" />
            <Metric label="监控项" value={`${monitors.length}`} tone="cyan" />
            <Metric label="未读" value={`${unreadCount}`} tone="coral" />
          </div>
        </header>

        {error && (
          <div className="flex items-start gap-2 border-2 border-[var(--coral)] bg-white p-3 text-sm hard-shadow">
            <XCircle aria-hidden="true" className="mt-0.5 text-[var(--coral)]" size={18} />
            <span>{error}</span>
          </div>
        )}

        <section className="grid gap-4 lg:grid-cols-[390px_1fr]">
          <aside className="flex flex-col gap-4">
            <Panel title="新监控" icon={<Plus size={18} aria-hidden="true" />}>
              <div className="grid gap-3">
                <label className="grid gap-1 text-sm font-bold">
                  关键词
                  <input
                    className="min-h-11 border-2 border-[var(--ink)] bg-white px-3 text-base"
                    value={keyword}
                    onChange={(event) => setKeyword(event.target.value)}
                  />
                </label>
                <label className="grid gap-1 text-sm font-bold">
                  范围
                  <input
                    className="min-h-11 border-2 border-[var(--ink)] bg-white px-3 text-base"
                    value={scope}
                    onChange={(event) => setScope(event.target.value)}
                  />
                </label>
                <div className="grid gap-2">
                  <span className="text-sm font-bold">信息源</span>
                  <div className="grid grid-cols-3 gap-2">
                    {sourceOptions.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={sources.includes(option.id)}
                        className={`min-h-11 border-2 border-[var(--ink)] px-2 text-sm font-bold transition ${
                          sources.includes(option.id)
                            ? "bg-[var(--acid)] text-[var(--ink)]"
                            : "bg-white text-[var(--ink)]"
                        }`}
                        onClick={() => toggleSource(option.id)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="grid gap-1 text-sm font-bold">
                  告警阈值 {threshold}
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={threshold}
                    onChange={(event) => setThreshold(Number(event.target.value))}
                  />
                </label>
                <label className="flex min-h-11 items-center justify-between gap-3 border-2 border-[var(--ink)] bg-white px-3 text-sm font-bold">
                  浏览器通知
                  <input
                    type="checkbox"
                    checked={browserNotifications}
                    onChange={(event) => setBrowserNotifications(event.target.checked)}
                  />
                </label>
                <label className="flex min-h-11 items-center justify-between gap-3 border-2 border-[var(--ink)] bg-white px-3 text-sm font-bold">
                  邮件通知
                  <input
                    type="checkbox"
                    checked={emailNotifications}
                    onChange={(event) => setEmailNotifications(event.target.checked)}
                  />
                </label>
                <button
                  type="button"
                  disabled={busy || !keyword.trim() || sources.length === 0}
                  className="flex min-h-12 items-center justify-center gap-2 border-2 border-[var(--ink)] bg-[var(--ink)] px-4 font-black text-white transition hover:bg-[var(--coral)] disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={createMonitor}
                >
                  <Plus size={18} aria-hidden="true" />
                  建立监控
                </button>
              </div>
            </Panel>

            <Panel title="系统状态" icon={<Activity size={18} aria-hidden="true" />}>
              <div className="grid gap-2 text-sm">
                <StatusRow label="运行状态" value={status} ready={status !== "failed"} />
                <StatusRow
                  label="OpenRouter"
                  value={settings?.services.openRouterReady ? "ready" : "missing model/key"}
                  ready={Boolean(settings?.services.openRouterReady)}
                />
                <label className="grid gap-1 border-2 border-[var(--ink)] bg-white p-2 text-sm font-bold">
                  <span className="flex items-center gap-2">
                    <Bot size={16} aria-hidden="true" />
                    OpenRouter 模型
                  </span>
                  <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                    <input
                      className="min-h-11 min-w-0 border-2 border-[var(--ink)] px-3 text-base"
                      value={openRouterModel}
                      placeholder="openai/gpt-4o-mini"
                      onChange={(event) => setOpenRouterModel(event.target.value)}
                    />
                    <button
                      type="button"
                      className="flex min-h-11 items-center justify-center gap-2 border-2 border-[var(--ink)] bg-[var(--acid)] px-3 font-black transition hover:bg-[var(--gold)] disabled:cursor-not-allowed disabled:opacity-50"
                      onClick={() => void saveOpenRouterModel()}
                      disabled={busy}
                    >
                      <Save size={16} aria-hidden="true" />
                      保存
                    </button>
                  </div>
                </label>
                <StatusRow
                  label="TwitterAPI.io"
                  value={settings?.config.hasTwitterApiKey ? "ready" : "missing key"}
                  ready={Boolean(settings?.config.hasTwitterApiKey)}
                />
                <StatusRow
                  label="SMTP"
                  value={settings?.services.emailReady ? "ready" : "not configured"}
                  ready={Boolean(settings?.services.emailReady)}
                />
                <button
                  type="button"
                  className="mt-2 flex min-h-11 items-center justify-center gap-2 border-2 border-[var(--ink)] bg-white px-3 font-bold transition hover:bg-[var(--cyan)]"
                  onClick={() => void requestPermission()}
                >
                  <Bell size={17} aria-hidden="true" />
                  通知权限：{permission}
                </button>
                <button
                  type="button"
                  className="flex min-h-11 items-center justify-center gap-2 border-2 border-[var(--ink)] bg-[var(--gold)] px-3 font-bold transition hover:bg-[var(--acid)] disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={() => void sendTestAlert()}
                  disabled={busy || monitors.length === 0}
                >
                  <Mail size={17} aria-hidden="true" />
                  测试推送
                </button>
              </div>
            </Panel>
          </aside>

          <section className="grid gap-4">
            <Panel title="监控队列" icon={<Radio size={18} aria-hidden="true" />}>
              {monitors.length === 0 ? (
                <EmptyState text="暂无监控项" />
              ) : (
                <div className="grid gap-3">
                  {monitors.map((monitor) => (
                    <article
                      key={monitor.id}
                      className="grid gap-3 border-2 border-[var(--ink)] bg-white p-3 md:grid-cols-[1fr_auto]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg font-black">{monitor.keyword}</h2>
                          <span className="border border-[var(--ink)] px-2 py-0.5 text-xs font-bold">
                            {monitor.threshold}
                          </span>
                          {monitor.sources.map((source) => (
                            <span key={source} className="bg-[var(--ink)] px-2 py-0.5 text-xs font-bold text-white">
                              {source}
                            </span>
                          ))}
                        </div>
                        <p className="mt-1 break-words text-sm text-neutral-600">{monitor.scope || "全域"}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 md:justify-end">
                        <button
                          type="button"
                          className="flex min-h-11 items-center gap-2 border-2 border-[var(--ink)] bg-[var(--acid)] px-3 font-bold transition hover:bg-[var(--gold)]"
                          onClick={() => void runMonitor(monitor.id)}
                          disabled={busy}
                        >
                          <Play size={16} aria-hidden="true" />
                          运行
                        </button>
                        <button
                          type="button"
                          aria-label={`删除 ${monitor.keyword}`}
                          className="grid min-h-11 min-w-11 place-items-center border-2 border-[var(--ink)] bg-white transition hover:bg-[var(--coral)]"
                          onClick={() => void deleteMonitor(monitor.id)}
                          disabled={busy}
                        >
                          <Trash2 size={17} aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </Panel>

            <div className="grid gap-4 xl:grid-cols-[1fr_310px]">
              <Panel title="告警流" icon={<BellRing size={18} aria-hidden="true" />}>
                {alerts.length === 0 ? (
                  <EmptyState text="还没有触发告警" />
                ) : (
                  <div className="grid gap-3">
                    {alerts.map((alert) => (
                      <article key={alert.id} className="border-2 border-[var(--ink)] bg-white p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <a
                              href={alert.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-base font-black underline decoration-[var(--coral)] decoration-2 underline-offset-4"
                            >
                              {alert.title}
                            </a>
                            <p className="mt-2 text-sm leading-6 text-neutral-700">{alert.summary}</p>
                          </div>
                          <span className="whitespace-nowrap bg-[var(--gold)] px-2 py-1 text-xs font-black">
                            {formatTime(alert.createdAt)}
                          </span>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </Panel>

              <Panel title="信源" icon={<CircleDot size={18} aria-hidden="true" />}>
                <div className="grid gap-2">
                  {sourcesHealth.map((source) => (
                    <div key={source.id} className="border-2 border-[var(--ink)] bg-white p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black">{source.name}</span>
                        {source.ready ? (
                          <CheckCircle2 className="text-green-700" size={18} aria-label="已就绪" />
                        ) : (
                          <XCircle className="text-[var(--coral)]" size={18} aria-label="未就绪" />
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-5 text-neutral-600">{source.note}</p>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="flex min-h-11 items-center justify-center gap-2 border-2 border-[var(--ink)] bg-white px-3 font-bold transition hover:bg-[var(--cyan)]"
                    onClick={() => void load()}
                  >
                    <RefreshCw size={16} aria-hidden="true" />
                    刷新
                  </button>
                </div>
              </Panel>
            </div>
          </section>
        </section>
      </div>
    </main>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone: "acid" | "cyan" | "coral" }) {
  const color = tone === "acid" ? "var(--acid)" : tone === "cyan" ? "var(--cyan)" : "var(--coral)";
  return (
    <div className="flex min-h-28 flex-col justify-between border border-white/15 p-3" style={{ background: color }}>
      <span className="text-xs font-black uppercase text-[var(--ink)]">{label}</span>
      <strong className="text-3xl font-black text-[var(--ink)]">{value}</strong>
    </div>
  );
}

function Panel({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border-2 border-[var(--ink)] bg-[#fffffb] p-3 hard-shadow">
      <div className="mb-3 flex items-center justify-between gap-3 border-b-2 border-[var(--ink)] pb-2">
        <h2 className="flex items-center gap-2 text-sm font-black uppercase">
          {icon}
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}

function StatusRow({ label, value, ready }: { label: string; value: string | undefined; ready: boolean }) {
  return (
    <div className="flex min-h-10 items-center justify-between gap-3 border border-[var(--ink)] bg-white px-2">
      <span className="font-bold">{label}</span>
      <span className={`text-xs font-black ${ready ? "text-green-700" : "text-[var(--coral)]"}`}>
        {value || "unknown"}
      </span>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="grid min-h-32 place-items-center border-2 border-dashed border-[var(--ink)] bg-white text-sm font-bold text-neutral-500">
      {text}
    </div>
  );
}

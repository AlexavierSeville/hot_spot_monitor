import {
  Activity,
  Bell,
  BellRing,
  Bot,
  CheckCircle2,
  Mail,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  XCircle
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useBrowserNotifications } from "./hooks/useBrowserNotifications";
import { useEventStream } from "./hooks/useEventStream";
import { api } from "./lib/api";
import type { Alert, Monitor, OpenRouterModel, Settings, SourceType } from "./types";

const sourceOptions: Array<{ id: SourceType; label: string }> = [
  { id: "web", label: "网页" },
  { id: "twitter", label: "X" },
  { id: "trusted", label: "官方源" }
];

const defaultOpenRouterModel: OpenRouterModel = "deepseek/deepseek-v4-flash";

const fallbackOpenRouterModels: Array<{ id: OpenRouterModel; label: string }> = [
  { id: "deepseek/deepseek-v4-flash", label: "DeepSeek V4 Flash (default)" },
  { id: "anthropic/claude-opus-4.8", label: "Claude Opus 4.8" },
  { id: "deepseek/deepseek-v4-pro", label: "DeepSeek V4 Pro" },
  { id: "z-ai/glm-5.2", label: "GLM 5.2" }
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
  const [openRouterModel, setOpenRouterModel] = useState<OpenRouterModel>(defaultOpenRouterModel);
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
    setOpenRouterModel(settingsData.services.openRouterModel || settingsData.services.defaultOpenRouterModel || defaultOpenRouterModel);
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
  const openRouterModels = settings?.services.openRouterModels?.length
    ? settings.services.openRouterModels
    : fallbackOpenRouterModels;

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
                hasOpenRouterModel: true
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
    <main className="pop-bg min-h-dvh bg-[var(--paper)] text-[var(--ink)]">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-5 sm:px-6 lg:px-8">
        <header className="pop-shell overflow-hidden">
          <div className="grid lg:grid-cols-[1fr_360px]">
            <div className="bg-white p-5 sm:p-7">
              <div className="mb-5 flex flex-wrap items-center gap-2">
                <Badge tone="blue" icon={<Sparkles size={15} aria-hidden="true" />}>
                  Hot Spot Monitor
                </Badge>
                <Badge tone="yellow">{settings?.config.checkIntervalMinutes ?? 60} 分钟巡检</Badge>
              </div>
              <h1 className="max-w-3xl text-4xl font-black leading-none sm:text-6xl">
                元仔热点雷达
              </h1>
              <p className="mt-4 max-w-2xl text-base font-semibold leading-7 text-neutral-700">
                更直观的工作流：创建关键词，运行检查，然后只看值得提醒的告警。
              </p>
            </div>
            <div className="grid grid-cols-3 border-t-[3px] border-[var(--ink)] lg:grid-cols-1 lg:border-l-[3px] lg:border-t-0">
              <HeroMetric label="信号" value={signalScore} color="bg-[var(--blue)]" />
              <HeroMetric label="监控" value={monitors.length} color="bg-[var(--green)]" />
              <HeroMetric label="未读" value={unreadCount} color="bg-[var(--pink)]" />
            </div>
          </div>
        </header>

        <section className="flex flex-wrap items-center gap-2">
          <StatusBadge label="运行" value={status} ready={status !== "failed"} />
          <StatusBadge
            label="OpenRouter"
            value={settings?.services.openRouterReady ? "已就绪" : "缺模型/Key"}
            ready={Boolean(settings?.services.openRouterReady)}
          />
          <StatusBadge
            label="Twitter"
            value={settings?.config.hasTwitterApiKey ? "已就绪" : "缺 Key"}
            ready={Boolean(settings?.config.hasTwitterApiKey)}
          />
          <StatusBadge
            label="邮件"
            value={settings?.services.emailReady ? "已就绪" : "未配置"}
            ready={Boolean(settings?.services.emailReady)}
          />
        </section>

        <section className="pop-shell bg-white p-4 sm:p-5">
          <SectionTitle step="AI" title="OpenRouter 模型" icon={<Bot size={18} aria-hidden="true" />} />
          <div className="grid gap-3 md:grid-cols-[1fr_auto]">
            <label className="grid gap-1 text-sm font-black">
              推理模型
              <select
                className="field"
                value={openRouterModel}
                onChange={(event) => setOpenRouterModel(event.target.value as OpenRouterModel)}
              >
                {openRouterModels.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="action-secondary self-end bg-[var(--yellow)]"
              onClick={() => void saveOpenRouterModel()}
              disabled={busy}
            >
              <Save size={17} aria-hidden="true" />
              保存
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="mini-tag bg-[var(--green)]">当前：{openRouterModel}</span>
            <span className="mini-tag bg-white">
              默认：{settings?.services.defaultOpenRouterModel ?? defaultOpenRouterModel}
            </span>
          </div>
        </section>

        {error && (
          <div className="flex items-start gap-2 border-[3px] border-[var(--ink)] bg-[var(--pink)] p-3 text-sm font-bold">
            <XCircle aria-hidden="true" className="mt-0.5 shrink-0" size={18} />
            <span>{error}</span>
          </div>
        )}

        <section className="pop-shell bg-white p-4 sm:p-5">
          <SectionTitle step="01" title="创建监控" icon={<Plus size={18} aria-hidden="true" />} />
          <div className="grid gap-3 lg:grid-cols-[1fr_1.4fr_auto]">
            <label className="grid gap-1 text-sm font-black">
              关键词
              <input className="field" value={keyword} onChange={(event) => setKeyword(event.target.value)} />
            </label>
            <label className="grid gap-1 text-sm font-black">
              范围
              <input className="field" value={scope} onChange={(event) => setScope(event.target.value)} />
            </label>
            <button
              type="button"
              disabled={busy || !keyword.trim() || sources.length === 0}
              className="action-primary self-end"
              onClick={createMonitor}
            >
              <Plus size={18} aria-hidden="true" />
              添加
            </button>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_260px_260px]">
            <div className="grid gap-2">
              <span className="text-sm font-black">信息源</span>
              <div className="flex flex-wrap gap-2">
                {sourceOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={sources.includes(option.id)}
                    className={`chip ${sources.includes(option.id) ? "chip-on" : ""}`}
                    onClick={() => toggleSource(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="grid gap-2 text-sm font-black">
              告警阈值：{threshold}
              <input
                type="range"
                min={0}
                max={100}
                value={threshold}
                onChange={(event) => setThreshold(Number(event.target.value))}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Toggle label="浏览器" checked={browserNotifications} onChange={setBrowserNotifications} />
              <Toggle label="邮件" checked={emailNotifications} onChange={setEmailNotifications} />
            </div>
          </div>
        </section>

        <section className="grid gap-5 xl:grid-cols-[1fr_0.9fr]">
          <div className="pop-shell bg-white p-4 sm:p-5">
            <SectionTitle step="02" title="当前监控" icon={<Radio size={18} aria-hidden="true" />} />
            {monitors.length === 0 ? (
              <EmptyState text="还没有监控项，先添加一个关键词。" />
            ) : (
              <div className="grid gap-3">
                {monitors.map((monitor) => (
                  <article key={monitor.id} className="monitor-row">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="break-words text-lg font-black">{monitor.keyword}</h2>
                        <span className="mini-tag bg-[var(--yellow)]">阈值 {monitor.threshold}</span>
                      </div>
                      <p className="mt-1 break-words text-sm font-semibold text-neutral-600">
                        {monitor.scope || "全域监控"}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {monitor.sources.map((source) => (
                          <span key={source} className="mini-tag bg-white">
                            {source}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button
                        type="button"
                        className="icon-action bg-[var(--green)]"
                        onClick={() => void runMonitor(monitor.id)}
                        disabled={busy}
                      >
                        <Play size={16} aria-hidden="true" />
                        运行
                      </button>
                      <button
                        type="button"
                        aria-label={`删除 ${monitor.keyword}`}
                        className="square-action bg-white hover:bg-[var(--pink)]"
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
          </div>

          <div className="flex flex-col gap-5">
            <section className="pop-shell bg-white p-4 sm:p-5">
              <SectionTitle step="03" title="通知测试" icon={<Bell size={18} aria-hidden="true" />} />
              <div className="grid gap-2 sm:grid-cols-2">
                <button type="button" className="action-secondary" onClick={() => void requestPermission()}>
                  <Bell size={17} aria-hidden="true" />
                  权限：{permission}
                </button>
                <button
                  type="button"
                  className="action-secondary bg-[var(--yellow)]"
                  onClick={() => void sendTestAlert()}
                  disabled={busy || monitors.length === 0}
                >
                  <Mail size={17} aria-hidden="true" />
                  测试推送
                </button>
              </div>
            </section>

            <section className="pop-shell bg-white p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <SectionTitle step="04" title="信源" icon={<Activity size={18} aria-hidden="true" />} compact />
                <button
                  type="button"
                  aria-label="刷新信源状态"
                  className="square-action bg-[var(--blue)]"
                  onClick={() => void load()}
                >
                  <RefreshCw size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="grid gap-2">
                {sourcesHealth.map((source) => (
                  <div key={source.id} className="source-row">
                    {source.ready ? (
                      <CheckCircle2 className="text-green-700" size={18} aria-label="已就绪" />
                    ) : (
                      <XCircle className="text-[var(--pink)]" size={18} aria-label="未就绪" />
                    )}
                    <div className="min-w-0">
                      <div className="font-black">{source.name}</div>
                      <p className="truncate text-xs font-semibold text-neutral-600">{source.note}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </section>

        <section className="pop-shell bg-white p-4 sm:p-5">
          <SectionTitle step="05" title="最新告警" icon={<BellRing size={18} aria-hidden="true" />} />
          {alerts.length === 0 ? (
            <EmptyState text="还没有告警。运行监控或发送测试推送后会出现在这里。" />
          ) : (
            <div className="grid gap-3">
              {alerts.map((alert) => (
                <article key={alert.id} className="alert-row">
                  <div className="min-w-0">
                    <a
                      href={alert.url}
                      target="_blank"
                      rel="noreferrer"
                      className="break-words text-base font-black underline decoration-[var(--pink)] decoration-[3px] underline-offset-4"
                    >
                      {alert.title}
                    </a>
                    <p className="mt-2 text-sm font-semibold leading-6 text-neutral-700">{alert.summary}</p>
                  </div>
                  <time className="mini-tag shrink-0 bg-[var(--yellow)]">{formatTime(alert.createdAt)}</time>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function HeroMetric({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className={`${color} flex min-h-24 flex-col justify-between border-[var(--ink)] p-4 lg:border-b-[3px] last:lg:border-b-0`}>
      <span className="text-xs font-black uppercase">{label}</span>
      <strong className="text-4xl font-black leading-none">{value}</strong>
    </div>
  );
}

function SectionTitle({ step, title, icon, compact = false }: { step: string; title: string; icon: ReactNode; compact?: boolean }) {
  return (
    <div className={`flex items-center gap-2 ${compact ? "" : "mb-4"}`}>
      <span className="grid h-8 w-8 place-items-center border-[3px] border-[var(--ink)] bg-[var(--yellow)] text-xs font-black">
        {step}
      </span>
      <h2 className="flex items-center gap-2 text-lg font-black">
        {icon}
        {title}
      </h2>
    </div>
  );
}

function Badge({ tone, icon, children }: { tone: "blue" | "yellow"; icon?: ReactNode; children: ReactNode }) {
  const color = tone === "blue" ? "bg-[var(--blue)]" : "bg-[var(--yellow)]";
  return (
    <span className={`${color} inline-flex min-h-8 items-center gap-1 border-[3px] border-[var(--ink)] px-2 text-xs font-black uppercase`}>
      {icon}
      {children}
    </span>
  );
}

function StatusBadge({ label, value, ready }: { label: string; value: string | undefined; ready: boolean }) {
  return (
    <div className={`inline-flex min-h-10 items-center gap-2 border-[3px] border-[var(--ink)] px-3 text-sm font-black ${ready ? "bg-[var(--green)]" : "bg-white"}`}>
      <span>{label}</span>
      <span className="text-xs text-neutral-700">{value || "unknown"}</span>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className={`toggle ${checked ? "toggle-on" : ""}`}>
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="grid min-h-28 place-items-center border-[3px] border-dashed border-[var(--ink)] bg-[var(--cream)] p-4 text-center text-sm font-black text-neutral-600">
      {text}
    </div>
  );
}

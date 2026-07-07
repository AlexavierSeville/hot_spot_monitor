import {
  Activity,
  Bell,
  BellRing,
  CheckCircle2,
  ExternalLink,
  Gauge,
  Mail,
  Plus,
  Radio,
  Radar,
  RefreshCw,
  Save,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle
} from "lucide-react";
import { motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { useBrowserNotifications } from "./hooks/useBrowserNotifications";
import { useEventStream } from "./hooks/useEventStream";
import { api } from "./lib/api";
import { cn } from "./lib/utils";
import { BackgroundBeams } from "./components/ui/background-beams";
import { BentoGrid, BentoGridItem } from "./components/ui/bento-grid";
import type { Alert, EmailSettings, Monitor, OpenRouterModel, Settings, SourceType } from "./types";

type SourceHealth = { id: SourceType; name: string; ready: boolean; note: string };
type MonitorInput = {
  keyword: string;
  scope: string;
  sources: SourceType[];
  browserNotifications: boolean;
  emailNotifications: boolean;
  threshold: number;
};

const defaultOpenRouterModel: OpenRouterModel = "deepseek/deepseek-v4-flash";

const fallbackOpenRouterModels: Array<{ id: OpenRouterModel; label: string }> = [
  { id: "deepseek/deepseek-v4-flash", label: "DeepSeek V4 Flash (default)" },
  { id: "anthropic/claude-opus-4.8", label: "Claude Opus 4.8" },
  { id: "deepseek/deepseek-v4-pro", label: "DeepSeek V4 Pro" },
  { id: "z-ai/glm-5.2", label: "GLM 5.2" }
];

const sourceOptions: Array<{ id: SourceType; label: string; description: string }> = [
  { id: "web", label: "网页搜索", description: "低频公开网页搜索与解析" },
  { id: "twitter", label: "X / Twitter", description: "从 TwitterAPI.io 获取实时讨论" },
  { id: "trusted", label: "可信源", description: "官方 RSS 与可信发布源" }
];

const navItems = [
  { to: "/", label: "情报流", icon: Radar },
  { to: "/monitors", label: "添加监控", icon: Plus },
  { to: "/settings", label: "设置", icon: SettingsIcon }
];

function formatTime(value?: string) {
  if (!value) return "时间未知";
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date(value));
}

function score(value?: number) {
  return Math.max(0, Math.min(100, Math.round(value ?? 0)));
}

function sourceLabel(source?: SourceType) {
  return sourceOptions.find((option) => option.id === source)?.label ?? source ?? "未知来源";
}

function collectSourceErrors(payload: unknown) {
  if (!payload || typeof payload !== "object") return [];
  if ("result" in payload) {
    const result = (payload as { result?: { sourceErrors?: string[] } }).result;
    return result?.sourceErrors || [];
  }
  if ("results" in payload) {
    const results = (payload as { results?: Array<{ sourceErrors?: string[] }> }).results || [];
    return results.flatMap((result) => result.sourceErrors || []);
  }
  return [];
}

export function WorkspaceApp() {
  return (
    <BrowserRouter>
      <HotSpotWorkspace />
    </BrowserRouter>
  );
}

function HotSpotWorkspace() {
  const location = useLocation();
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [sourcesHealth, setSourcesHealth] = useState<SourceHealth[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("待命");
  const [error, setError] = useState("");
  const { permission, requestPermission, notify } = useBrowserNotifications();

  const refreshAlerts = useCallback(async () => {
    const alertData = await api.listAlerts();
    setAlerts(alertData.alerts);
  }, []);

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
    setSourcesHealth(sourceData.sources);
  }, []);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [load]);

  const handleAlert = useCallback(
    (alert: Alert) => {
      notify(alert);
      void refreshAlerts().catch((err) => setError(err instanceof Error ? err.message : String(err)));
    },
    [notify, refreshAlerts]
  );

  const handleRunStatus = useCallback((payload: unknown) => {
    if (typeof payload === "object" && payload && "status" in payload) {
      setStatus(String((payload as { status: unknown }).status));
    }
  }, []);

  useEventStream({ onAlert: handleAlert, onRunStatus: handleRunStatus });

  async function createMonitor(input: MonitorInput) {
    setBusy(true);
    setError("");
    try {
      const result = await api.createMonitor(input);
      setMonitors((current) => [result.monitor, ...current]);
      setStatus("monitor_created");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      throw err;
    } finally {
      setBusy(false);
    }
  }

  async function runMonitor(id: string) {
    setBusy(true);
    setError("");
    setStatus("running");
    try {
      const result = await api.runMonitor(id);
      await load();
      const sourceErrors = collectSourceErrors(result);
      if (sourceErrors.length) {
        setError(`部分信源失败：${sourceErrors.join("；")}`);
      }
      setStatus("finished");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStatus("failed");
    } finally {
      setBusy(false);
    }
  }

  async function runAll() {
    setBusy(true);
    setError("");
    setStatus("running_all");
    try {
      const result = await api.runAll();
      await load();
      const sourceErrors = collectSourceErrors(result);
      if (sourceErrors.length) {
        setError(`部分信源失败：${sourceErrors.join("；")}`);
      } else if (result.skipped) {
        setError(result.reason || "巡检正在进行中，请稍后再试。");
      }
      setStatus("finished");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStatus("failed");
    } finally {
      setBusy(false);
    }
  }

  async function deleteMonitor(id: string) {
    if (!window.confirm("确定删除这个监控吗？")) return;
    setBusy(true);
    setError("");
    try {
      const response = await api.deleteMonitor(id);
      if (!response.ok) throw new Error(`删除失败：${response.status}`);
      setMonitors((current) => current.filter((monitor) => monitor.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveOpenRouterModel(model: OpenRouterModel) {
    setBusy(true);
    setError("");
    try {
      const result = await api.updateOpenRouterModel(model);
      setSettings((current) =>
        current
          ? {
              ...current,
              config: { ...current.config, hasOpenRouterModel: true },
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

  async function saveEmailSettings(input: Partial<EmailSettings> & { smtpPass?: string }) {
    setBusy(true);
    setError("");
    try {
      const result = await api.updateEmailSettings(input);
      setSettings((current) =>
        current
          ? {
              ...current,
              config: { ...current.config, hasSmtp: result.emailReady },
              services: {
                ...current.services,
                emailReady: result.emailReady,
                emailSettings: result.emailSettings
              }
            }
          : current
      );
      setStatus("email_saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function testEmail() {
    setBusy(true);
    setError("");
    try {
      const result = await api.testEmail();
      if (!result.ok) {
        setError(result.error || "SMTP 验证失败，请检查邮件配置。");
      } else {
        setStatus("email_verified");
      }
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
      notify(result.alert);
      await refreshAlerts();
      setStatus("test_alert_sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function markAlertRead(id: string) {
    try {
      await api.markAlertRead(id);
      setAlerts((current) => current.map((alert) => (alert.id === id ? { ...alert, status: "read" } : alert)));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <AppShell
      status={status}
      error={error}
      unreadCount={alerts.filter((alert) => alert.status === "unread").length}
      locationPath={location.pathname}
    >
      <Routes>
        <Route
          path="/"
          element={
            <HomePage
              alerts={alerts}
              monitors={monitors}
              sourcesHealth={sourcesHealth}
              busy={busy}
              onRefresh={load}
              onRunAll={runAll}
              onMarkRead={markAlertRead}
            />
          }
        />
        <Route
          path="/monitors"
          element={
            <MonitorsPage
              monitors={monitors}
              busy={busy}
              onCreate={createMonitor}
              onRunMonitor={runMonitor}
              onDeleteMonitor={deleteMonitor}
            />
          }
        />
        <Route
          path="/settings"
          element={
            <SettingsPage
              settings={settings}
              sourcesHealth={sourcesHealth}
              monitors={monitors}
              busy={busy}
              permission={permission}
                  onRefresh={load}
                  onSaveModel={saveOpenRouterModel}
                  onSaveEmailSettings={saveEmailSettings}
                  onTestEmail={testEmail}
                  onRequestPermission={requestPermission}
                  onSendTestAlert={sendTestAlert}
                />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

function AppShell({
  children,
  status,
  error,
  unreadCount,
  locationPath
}: {
  children: ReactNode;
  status: string;
  error: string;
  unreadCount: number;
  locationPath: string;
}) {
  const pageTitle =
    locationPath === "/monitors" ? "添加监控" : locationPath === "/settings" ? "系统设置" : "热点情报流";

  return (
    <main className="app-bg min-h-dvh overflow-x-hidden bg-slate-950 text-slate-100">
      <BackgroundBeams />
      <a className="skip-link" href="#workspace-content">
        跳到主要内容
      </a>
      <aside className="fixed left-0 top-0 z-30 hidden h-dvh w-72 border-r border-white/10 bg-slate-950/70 px-5 py-6 backdrop-blur-xl lg:block">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl border border-cyan-300/30 bg-cyan-300/10 text-cyan-200 shadow-lg shadow-cyan-500/10">
            <Radar size={22} aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-cyan-200/70">Yuanzi Intel</p>
            <h1 className="text-lg font-black text-white">AI 情报雷达</h1>
          </div>
        </div>
        <nav className="mt-10 grid gap-2" aria-label="主导航">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }: { isActive: boolean }) => cn("nav-link", isActive && "nav-link-active")}
            >
              <item.icon size={18} aria-hidden="true" />
              <span>{item.label}</span>
              {item.to === "/" && unreadCount > 0 ? <span className="nav-pill">{unreadCount}</span> : null}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto pt-10">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-slate-400">Status</p>
            <div className="mt-2 flex items-center gap-2 text-sm font-semibold text-cyan-100">
              <span className="h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_18px_rgba(34,211,238,0.9)]" />
              {status}
            </div>
          </div>
        </div>
      </aside>

      <section className="relative z-10 min-h-dvh pb-28 lg:pl-72 lg:pb-0">
        <header className="sticky top-0 z-20 border-b border-white/10 bg-slate-950/55 px-4 py-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-200/70">Hot Spot Monitor</p>
              <h2 className="text-xl font-black text-white sm:text-2xl">{pageTitle}</h2>
            </div>
            <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-slate-300 sm:flex">
              <Activity size={16} aria-hidden="true" className="text-cyan-200" />
              <span>{status}</span>
            </div>
          </div>
        </header>

        {error ? (
          <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex items-start gap-3 rounded-2xl border border-rose-400/40 bg-rose-500/10 p-4 text-sm text-rose-100">
              <XCircle size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          </div>
        ) : null}

        <div id="workspace-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </section>

      <nav className="fixed inset-x-3 bottom-3 z-40 grid grid-cols-3 rounded-3xl border border-white/10 bg-slate-950/80 p-2 shadow-2xl shadow-black/40 backdrop-blur-xl lg:hidden" aria-label="移动端导航">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            className={({ isActive }: { isActive: boolean }) => cn("mobile-nav-link", isActive && "mobile-nav-link-active")}
          >
            <item.icon size={18} aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </main>
  );
}

function HomePage({
  alerts,
  monitors,
  sourcesHealth,
  busy,
  onRefresh,
  onRunAll,
  onMarkRead
}: {
  alerts: Alert[];
  monitors: Monitor[];
  sourcesHealth: SourceHealth[];
  busy: boolean;
  onRefresh: () => Promise<void>;
  onRunAll: () => Promise<void>;
  onMarkRead: (id: string) => Promise<void>;
}) {
  const featured = useMemo(
    () =>
      [...alerts].sort(
        (a, b) =>
          score(b.hotnessScore) - score(a.hotnessScore) ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )[0],
    [alerts]
  );
  const unreadCount = alerts.filter((alert) => alert.status === "unread").length;
  const readySources = sourcesHealth.filter((source) => source.ready).length;

  return (
    <div className="page-route page-route-home">
      <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-cyan-400/15 via-indigo-500/10 to-fuchsia-500/15 p-6 shadow-2xl shadow-cyan-950/30 sm:p-8">
        <div className="absolute right-8 top-8 h-40 w-40 rounded-full bg-cyan-300/20 blur-3xl" aria-hidden="true" />
        <div className="relative grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/25 bg-cyan-300/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.24em] text-cyan-100">
              <Sparkles size={14} aria-hidden="true" />
              Live Intel
            </div>
            <h2 className="mt-5 max-w-3xl text-4xl font-black leading-tight text-white sm:text-6xl">
              现在最值得发的 AI 热点
            </h2>
            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300 sm:text-lg">
              把机器替你盯着搜索源、X/Twitter 和可信发布源。你只需要看哪些情报值得立刻写、立刻讲、立刻分享。
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" className="primary-action" onClick={() => void onRunAll()} disabled={busy}>
                <RefreshCw size={17} aria-hidden="true" />
                立即巡检
              </button>
              <button type="button" className="ghost-action" onClick={() => void onRefresh()} disabled={busy}>
                刷新情报
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-2">
            <MetricCard label="热点" value={alerts.length} icon={<BellRing size={18} aria-hidden="true" />} />
            <MetricCard label="未读" value={unreadCount} icon={<Bell size={18} aria-hidden="true" />} />
            <MetricCard label="监控" value={monitors.length} icon={<Radio size={18} aria-hidden="true" />} />
            <MetricCard label="信源" value={`${readySources}/${sourcesHealth.length || 3}`} icon={<ShieldCheck size={18} aria-hidden="true" />} />
          </div>
        </div>
      </section>

      {featured ? (
        <section className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
          <SpotlightAlert alert={featured} onMarkRead={onMarkRead} />
          <BentoGrid className="xl:grid-cols-2">
            {alerts
              .filter((alert) => alert.id !== featured.id)
              .slice(0, 4)
              .map((alert) => (
                <AlertCard key={alert.id} alert={alert} onMarkRead={onMarkRead} />
              ))}
          </BentoGrid>
        </section>
      ) : (
        <EmptyIntel />
      )}

      {alerts.length > 5 ? (
        <section>
          <SectionHeading eyebrow="INTEL STREAM" title="更多热点" />
          <BentoGrid className="mt-4">
            {alerts.slice(5).map((alert) => (
              <AlertCard key={alert.id} alert={alert} onMarkRead={onMarkRead} />
            ))}
          </BentoGrid>
        </section>
      ) : null}
    </div>
  );
}

function SpotlightAlert({ alert, onMarkRead }: { alert: Alert; onMarkRead: (id: string) => Promise<void> }) {
  return (
    <BentoGridItem className="min-h-[420px] border-cyan-300/30 bg-cyan-300/[0.08] xl:col-span-1">
      <div className="flex h-full flex-col">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-100">
          <Sparkles size={15} aria-hidden="true" />
          现在最值得发
          {alert.status === "unread" ? <span className="status-dot">未读</span> : null}
        </div>
        <h3 className="mt-4 text-2xl font-black leading-tight text-white sm:text-3xl">{alert.title}</h3>
        <p className="mt-4 text-sm leading-7 text-slate-300">{alert.summary}</p>
        {alert.contentAngle ? (
          <div className="mt-5 rounded-2xl border border-fuchsia-300/20 bg-fuchsia-300/10 p-4">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-fuchsia-100">选题角度</p>
            <p className="mt-2 text-sm leading-6 text-fuchsia-50">{alert.contentAngle}</p>
          </div>
        ) : null}
        <ScoreCluster alert={alert} />
        <div className="mt-auto flex flex-wrap gap-3 pt-6">
          <a className="primary-action" href={alert.url} target="_blank" rel="noreferrer">
            <ExternalLink size={17} aria-hidden="true" />
            打开原文
          </a>
          {alert.status === "unread" ? (
            <button type="button" className="secondary-action" onClick={() => void onMarkRead(alert.id)}>
              标为已读
            </button>
          ) : null}
        </div>
      </div>
    </BentoGridItem>
  );
}

function AlertCard({ alert, onMarkRead }: { alert: Alert; onMarkRead: (id: string) => Promise<void> }) {
  return (
    <BentoGridItem>
      <div className="flex min-h-[290px] flex-col">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-2 py-1 font-semibold text-cyan-100">
            {sourceLabel(alert.sourceType)}
          </span>
          <span>{formatTime(alert.publishedAt || alert.createdAt)}</span>
          {alert.status === "unread" ? <span className="status-dot">未读</span> : null}
        </div>
        <h3 className="mt-4 text-lg font-black leading-snug text-white">{alert.title}</h3>
        <p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-300">{alert.summary}</p>
        {alert.reason ? <p className="mt-3 text-xs leading-5 text-slate-400">AI 判断：{alert.reason}</p> : null}
        <div className="mt-4 flex flex-wrap gap-2">
          {(alert.tags || []).slice(0, 4).map((tag) => (
            <span key={tag} className="tag">
              {tag}
            </span>
          ))}
        </div>
        <ScoreCluster alert={alert} compact />
        <div className="mt-auto flex flex-wrap gap-2 pt-5">
          <a className="small-action" href={alert.url} target="_blank" rel="noreferrer">
            <ExternalLink size={15} aria-hidden="true" />
            原文
          </a>
          {alert.status === "unread" ? (
            <button type="button" className="small-action" onClick={() => void onMarkRead(alert.id)}>
              已读
            </button>
          ) : null}
        </div>
      </div>
    </BentoGridItem>
  );
}

function MonitorsPage({
  monitors,
  busy,
  onCreate,
  onRunMonitor,
  onDeleteMonitor
}: {
  monitors: Monitor[];
  busy: boolean;
  onCreate: (input: MonitorInput) => Promise<void>;
  onRunMonitor: (id: string) => Promise<void>;
  onDeleteMonitor: (id: string) => Promise<void>;
}) {
  const [keyword, setKeyword] = useState("AI 编程");
  const [scope, setScope] = useState("大模型更新 OR coding agent");
  const [sources, setSources] = useState<SourceType[]>(["web", "twitter", "trusted"]);
  const [threshold, setThreshold] = useState(70);
  const [browserNotifications, setBrowserNotifications] = useState(true);
  const [emailNotifications, setEmailNotifications] = useState(false);

  function toggleSource(source: SourceType) {
    setSources((current) => (current.includes(source) ? current.filter((item) => item !== source) : [...current, source]));
  }

  async function submit() {
    await onCreate({ keyword, scope, sources, threshold, browserNotifications, emailNotifications });
  }

  return (
    <div className="page-route page-route-monitors">
      <PageIntro
        eyebrow="SIGNAL SETUP"
        title="添加你想抢先发现的热点"
        description="把关键词、范围和信源交给系统巡检。表单只保留必要决策，不让设置打断你的创作节奏。"
      />

      <section className="glass-panel p-5 sm:p-6">
        <div className="grid gap-5 xl:grid-cols-[1fr_0.9fr]">
          <div className="grid gap-4">
            <label className="field-label">
              关键词
              <input className="field" value={keyword} onChange={(event) => setKeyword(event.target.value)} />
            </label>
            <label className="field-label">
              语境范围
              <input className="field" value={scope} onChange={(event) => setScope(event.target.value)} />
              <span className="text-xs font-medium leading-5 text-slate-400">
                用来限定搜索和 AI 判断的上下文。比如关键词“Claude”，语境范围填“AI 编程 / coding agent”，系统会降低无关新闻的优先级。
              </span>
            </label>
            <div>
              <p className="field-label mb-2">信息源</p>
              <div className="grid gap-3 md:grid-cols-3">
                {sourceOptions.map((source) => (
                  <button
                    key={source.id}
                    type="button"
                    className={cn("source-toggle", sources.includes(source.id) && "source-toggle-on")}
                    aria-pressed={sources.includes(source.id)}
                    onClick={() => toggleSource(source.id)}
                  >
                    <span className="font-bold">{source.label}</span>
                    <span className="text-xs text-slate-400">{source.description}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid content-start gap-4 rounded-3xl border border-white/10 bg-white/[0.04] p-4">
            <label className="field-label">
              告警阈值：{threshold}
              <input
                className="accent-cyan-300"
                type="range"
                min={0}
                max={100}
                value={threshold}
                onChange={(event) => setThreshold(Number(event.target.value))}
              />
            </label>
            <Toggle label="浏览器实时推送" checked={browserNotifications} onChange={setBrowserNotifications} />
            <Toggle label="邮件通知" checked={emailNotifications} onChange={setEmailNotifications} />
            <button
              type="button"
              className="primary-action mt-2"
              disabled={busy || !keyword.trim() || sources.length === 0}
              onClick={() => void submit()}
            >
              <Plus size={17} aria-hidden="true" />
              建立监控
            </button>
          </div>
        </div>
      </section>

      <section>
        <SectionHeading eyebrow="WATCHLIST" title="当前监控队列" />
        <div className="mt-4 grid gap-3">
          {monitors.length === 0 ? (
            <EmptyPanel text="还没有监控项。先添加一个关键词，系统才会开始替你盯热点。" />
          ) : (
            monitors.map((monitor) => (
              <article key={monitor.id} className="glass-panel flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="break-words text-lg font-black text-white">{monitor.keyword}</h3>
                    <span className="tag">阈值 {monitor.threshold}</span>
                    {monitor.enabled ? <span className="tag tag-green">运行中</span> : <span className="tag">暂停</span>}
                  </div>
                  <p className="mt-2 break-words text-sm text-slate-400">{monitor.scope || "全域监控"}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {monitor.sources.map((source) => (
                      <span key={source} className="tag">
                        {sourceLabel(source)}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className="small-action" type="button" disabled={busy} onClick={() => void onRunMonitor(monitor.id)}>
                    <RefreshCw size={15} aria-hidden="true" />
                    运行
                  </button>
                  <button className="danger-action" type="button" disabled={busy} onClick={() => void onDeleteMonitor(monitor.id)}>
                    <Trash2 size={15} aria-hidden="true" />
                    删除
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function SettingsPage({
  settings,
  sourcesHealth,
  monitors,
  busy,
  permission,
  onRefresh,
  onSaveModel,
  onSaveEmailSettings,
  onTestEmail,
  onRequestPermission,
  onSendTestAlert
}: {
  settings: Settings | null;
  sourcesHealth: SourceHealth[];
  monitors: Monitor[];
  busy: boolean;
  permission: string;
  onRefresh: () => Promise<void>;
  onSaveModel: (model: OpenRouterModel) => Promise<void>;
  onSaveEmailSettings: (input: Partial<EmailSettings> & { smtpPass?: string }) => Promise<void>;
  onTestEmail: () => Promise<void>;
  onRequestPermission: () => Promise<string>;
  onSendTestAlert: () => Promise<void>;
}) {
  const modelOptions = settings?.services.openRouterModels?.length ? settings.services.openRouterModels : fallbackOpenRouterModels;
  const [selectedModel, setSelectedModel] = useState<OpenRouterModel>(
    settings?.services.openRouterModel || settings?.services.defaultOpenRouterModel || defaultOpenRouterModel
  );
  const [emailDraft, setEmailDraft] = useState({
    smtpHost: "",
    smtpPort: 587,
    smtpSecure: false,
    smtpUser: "",
    smtpPass: "",
    mailFrom: "",
    mailTo: ""
  });

  useEffect(() => {
    setSelectedModel(settings?.services.openRouterModel || settings?.services.defaultOpenRouterModel || defaultOpenRouterModel);
  }, [settings?.services.defaultOpenRouterModel, settings?.services.openRouterModel]);

  useEffect(() => {
    const emailSettings = settings?.services.emailSettings;
    if (!emailSettings) return;
    setEmailDraft({
      smtpHost: emailSettings.smtpHost || "",
      smtpPort: emailSettings.smtpPort || 587,
      smtpSecure: Boolean(emailSettings.smtpSecure),
      smtpUser: emailSettings.smtpUser || "",
      smtpPass: "",
      mailFrom: emailSettings.mailFrom || "",
      mailTo: emailSettings.mailTo || ""
    });
  }, [settings?.services.emailSettings]);

  return (
    <div className="page-route page-route-settings">
      <PageIntro
        eyebrow="CONTROL ROOM"
        title="系统设置"
        description="这里集中处理模型选择、通知权限和信源状态。密钥仍保存在本地 .env，不在网页里暴露。"
      />

      <section className="grid gap-4 xl:grid-cols-[1fr_0.9fr]">
        <div className="glass-panel p-5">
          <SectionHeading eyebrow="OPENROUTER" title="AI 判定模型" compact />
          <label className="field-label mt-4">
            推理模型
            <select
              className="field"
              value={selectedModel}
              onChange={(event) => setSelectedModel(event.target.value as OpenRouterModel)}
            >
              {modelOptions.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.label}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-4 flex flex-wrap gap-3">
            <button className="primary-action" type="button" disabled={busy} onClick={() => void onSaveModel(selectedModel)}>
              <Save size={17} aria-hidden="true" />
              保存模型
            </button>
            <span className="tag tag-green">默认 {settings?.services.defaultOpenRouterModel ?? defaultOpenRouterModel}</span>
          </div>
        </div>

        <div className="glass-panel p-5">
          <SectionHeading eyebrow="NOTIFY" title="通知测试" compact />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <button className="secondary-action" type="button" onClick={() => void onRequestPermission()}>
              <Bell size={17} aria-hidden="true" />
              权限：{permission}
            </button>
            <button className="secondary-action" type="button" disabled={busy || monitors.length === 0} onClick={() => void onSendTestAlert()}>
              <Mail size={17} aria-hidden="true" />
              测试推送
            </button>
          </div>
        </div>
      </section>

      <section className="glass-panel p-5">
        <SectionHeading eyebrow="SMTP" title="邮件通知配置" compact />
        <p className="mt-2 text-sm leading-6 text-slate-400">
          用于真正发送热点邮件。密码不会回显；如果已保存过密码，留空会继续沿用旧密码。
        </p>
        <div className="mt-5 grid gap-4 xl:grid-cols-2">
          <label className="field-label">
            SMTP Host
            <input
              className="field"
              value={emailDraft.smtpHost}
              placeholder="smtp.example.com"
              onChange={(event) => setEmailDraft((current) => ({ ...current, smtpHost: event.target.value }))}
            />
          </label>
          <label className="field-label">
            SMTP Port
            <input
              className="field"
              type="number"
              min={1}
              max={65535}
              value={emailDraft.smtpPort}
              onChange={(event) => setEmailDraft((current) => ({ ...current, smtpPort: Number(event.target.value) }))}
            />
          </label>
          <label className="field-label">
            SMTP User
            <input
              className="field"
              value={emailDraft.smtpUser}
              placeholder="可选"
              onChange={(event) => setEmailDraft((current) => ({ ...current, smtpUser: event.target.value }))}
            />
          </label>
          <label className="field-label">
            SMTP Password
            <input
              className="field"
              type="password"
              value={emailDraft.smtpPass}
              placeholder={settings?.services.emailSettings?.hasSmtpPass ? "已保存，留空不修改" : "可选"}
              onChange={(event) => setEmailDraft((current) => ({ ...current, smtpPass: event.target.value }))}
            />
          </label>
          <label className="field-label">
            发件人
            <input
              className="field"
              value={emailDraft.mailFrom}
              placeholder="Yuanzi <alerts@example.com>"
              onChange={(event) => setEmailDraft((current) => ({ ...current, mailFrom: event.target.value }))}
            />
          </label>
          <label className="field-label">
            收件人
            <input
              className="field"
              value={emailDraft.mailTo}
              placeholder="you@example.com"
              onChange={(event) => setEmailDraft((current) => ({ ...current, mailTo: event.target.value }))}
            />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Toggle
            label="使用 SSL / TLS"
            checked={emailDraft.smtpSecure}
            onChange={(checked) => setEmailDraft((current) => ({ ...current, smtpSecure: checked }))}
          />
          <button
            className="primary-action"
            type="button"
            disabled={busy}
            onClick={() =>
              void onSaveEmailSettings({
                ...emailDraft,
                smtpPass: emailDraft.smtpPass || undefined
              })
            }
          >
            <Save size={17} aria-hidden="true" />
            保存邮件配置
          </button>
          <button className="secondary-action" type="button" disabled={busy} onClick={() => void onTestEmail()}>
            <Mail size={17} aria-hidden="true" />
            验证 SMTP
          </button>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
        <div className="glass-panel p-5">
          <SectionHeading eyebrow="SERVICE" title="服务状态" compact />
          <div className="mt-4 grid gap-3">
            <StatusRow label="OpenRouter" value={settings?.services.openRouterReady ? "已就绪" : "缺 Key 或模型"} ready={Boolean(settings?.services.openRouterReady)} />
            <StatusRow label="TwitterAPI.io" value={settings?.config.hasTwitterApiKey ? "已就绪" : "缺 Key"} ready={Boolean(settings?.config.hasTwitterApiKey)} />
            <StatusRow label="SMTP 邮件" value={settings?.services.emailReady ? "已就绪" : "未配置"} ready={Boolean(settings?.services.emailReady)} />
            <StatusRow label="SSE 连接" value={`${settings?.services.sseClients ?? 0} 个浏览器`} ready />
            <StatusRow label="巡检频率" value={`${settings?.config.checkIntervalMinutes ?? 60} 分钟`} ready />
          </div>
        </div>

        <div className="glass-panel p-5">
          <div className="flex items-center justify-between gap-3">
            <SectionHeading eyebrow="SOURCES" title="信源健康" compact />
            <button className="small-action" type="button" onClick={() => void onRefresh()} disabled={busy}>
              <RefreshCw size={15} aria-hidden="true" />
              刷新
            </button>
          </div>
          <div className="mt-4 grid gap-3">
            {sourcesHealth.map((source) => (
              <div key={source.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-white">{source.name}</p>
                    <p className="mt-1 text-sm text-slate-400">{source.note}</p>
                  </div>
                  {source.ready ? <CheckCircle2 className="text-emerald-300" aria-label="已就绪" /> : <XCircle className="text-rose-300" aria-label="未就绪" />}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function MetricCard({ label, value, icon }: { label: string; value: ReactNode; icon: ReactNode }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-slate-950/45 p-4 backdrop-blur">
      <div className="flex items-center justify-between text-cyan-100">
        <span className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">{label}</span>
        {icon}
      </div>
      <strong className="mt-5 block text-3xl font-black text-white">{value}</strong>
    </div>
  );
}

function ScoreCluster({ alert, compact = false }: { alert: Alert; compact?: boolean }) {
  return (
    <div className={cn("mt-5 grid gap-3", compact ? "grid-cols-3" : "sm:grid-cols-3")}>
      <ScoreMeter label="热度" value={score(alert.hotnessScore)} tone="cyan" />
      <ScoreMeter label="可信" value={score(alert.credibilityScore)} tone="emerald" />
      <ScoreMeter label="假冒风险" value={score(alert.fakeRiskScore)} tone="rose" inverted />
    </div>
  );
}

function ScoreMeter({
  label,
  value,
  tone,
  inverted = false
}: {
  label: string;
  value: number;
  tone: "cyan" | "emerald" | "rose";
  inverted?: boolean;
}) {
  const color = tone === "cyan" ? "bg-cyan-300" : tone === "emerald" ? "bg-emerald-300" : "bg-rose-300";
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
        <span>{label}</span>
        <span className={cn("font-bold", inverted && value > 70 ? "text-rose-200" : "text-slate-200")}>{value}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className={cn("h-full rounded-full", color)} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function PageIntro({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <section>
      <p className="text-xs font-bold uppercase tracking-[0.28em] text-cyan-200/70">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-black text-white sm:text-5xl">{title}</h2>
      <p className="mt-3 max-w-3xl text-base leading-7 text-slate-300">{description}</p>
    </section>
  );
}

function SectionHeading({ eyebrow, title, compact = false }: { eyebrow: string; title: string; compact?: boolean }) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.22em] text-cyan-200/70">{eyebrow}</p>
      <h2 className={cn("font-black text-white", compact ? "mt-1 text-xl" : "mt-2 text-2xl")}>{title}</h2>
    </div>
  );
}

function StatusRow({ label, value, ready }: { label: string; value: string; ready: boolean }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4">
      <span className="font-semibold text-slate-200">{label}</span>
      <span className={cn("text-sm font-bold", ready ? "text-emerald-200" : "text-rose-200")}>{value}</span>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className={cn("toggle-control", checked && "toggle-control-on")}>
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

function EmptyPanel({ text }: { text: string }) {
  return (
    <div className="grid min-h-40 place-items-center rounded-3xl border border-dashed border-cyan-300/25 bg-cyan-300/[0.04] p-6 text-center text-sm font-semibold text-slate-300">
      {text}
    </div>
  );
}

function EmptyIntel() {
  return (
    <div className="glass-panel grid min-h-[340px] place-items-center p-8 text-center">
      <div>
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl border border-cyan-300/30 bg-cyan-300/10 text-cyan-100">
          <Gauge size={28} aria-hidden="true" />
        </div>
        <h3 className="mt-5 text-2xl font-black text-white">还没有热点进入雷达</h3>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-400">
          先添加一个监控关键词，再运行一次巡检。下一条值得第一时间分享的 AI 情报会出现在这里。
        </p>
        <div className="mt-6 flex justify-center">
          <Link className="primary-action" to="/monitors">
            <Plus size={17} aria-hidden="true" />
            添加监控
          </Link>
        </div>
      </div>
    </div>
  );
}

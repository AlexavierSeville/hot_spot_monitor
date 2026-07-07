import {
  Activity,
  Bell,
  BellRing,
  CheckCircle2,
  Clock3,
  Cpu,
  ExternalLink,
  Gauge,
  Mail,
  Plus,
  Radio,
  Radar,
  RefreshCw,
  Save,
  Search,
  Send,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Wifi,
  XCircle,
  Zap
} from "lucide-react";
import { motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { BackgroundBeams } from "./components/ui/background-beams";
import { BentoGrid, BentoGridItem } from "./components/ui/bento-grid";
import { useBrowserNotifications } from "./hooks/useBrowserNotifications";
import { useEventStream } from "./hooks/useEventStream";
import { api } from "./lib/api";
import { cn } from "./lib/utils";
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
  { id: "deepseek/deepseek-v4-flash", label: "DeepSeek V4 Flash" },
  { id: "anthropic/claude-opus-4.8", label: "Claude Opus 4.8" },
  { id: "deepseek/deepseek-v4-pro", label: "DeepSeek V4 Pro" },
  { id: "z-ai/glm-5.2", label: "GLM 5.2" }
];

const sourceOptions: Array<{ id: SourceType; label: string; description: string }> = [
  { id: "web", label: "网页搜索", description: "低频抓取公开网页与搜索结果" },
  { id: "twitter", label: "X / Twitter", description: "通过 TwitterAPI.io 捕捉实时讨论" },
  { id: "trusted", label: "可信源", description: "官方 RSS、发布页与高可信来源" }
];

const navItems = [
  { to: "/", label: "情报流", icon: Radar },
  { to: "/monitors", label: "监控", icon: Plus },
  { to: "/settings", label: "设置", icon: SettingsIcon }
];

function formatTime(value?: string) {
  if (!value) return "时间未知";
  const time = new Date(value);
  if (Number.isNaN(time.getTime())) return "时间未知";
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    month: "2-digit",
    day: "2-digit"
  }).format(time);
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

export function IntelWorkspaceApp() {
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
  const [status, setStatus] = useState("standby");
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
  const pageTitle = locationPath === "/monitors" ? "监控编排" : locationPath === "/settings" ? "控制台设置" : "情报雷达";

  return (
    <main className="app-bg min-h-dvh overflow-x-hidden bg-slate-950 text-slate-100">
      <BackgroundBeams className="fixed" />
      <a className="skip-link" href="#workspace-content">
        跳到主要内容
      </a>

      <aside className="workspace-sidebar">
        <Link to="/" className="brand-lockup" aria-label="返回情报流首页">
          <span className="brand-mark">
            <Radar size={22} aria-hidden="true" />
          </span>
          <span>
            <span className="brand-kicker">YUANZI INTEL</span>
            <span className="brand-title">AI 情报雷达</span>
          </span>
        </Link>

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

        <div className="sidebar-status">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Scan Status</p>
          <div className="mt-3 flex items-center gap-2 text-sm font-semibold text-cyan-100">
            <span className="signal-dot" />
            {status}
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">保持低频、多源、AI 判定，少打扰但不漏掉值得发的内容。</p>
        </div>
      </aside>

      <section className="relative z-10 min-h-dvh pb-28 lg:pl-72 lg:pb-0">
        <header className="workspace-topbar">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-200/70">Hot Spot Monitor</p>
              <h1 className="text-xl font-black text-white sm:text-2xl">{pageTitle}</h1>
            </div>
            <div className="hidden items-center gap-2 rounded-lg border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-slate-300 sm:flex">
              <Activity size={16} aria-hidden="true" className="text-cyan-200" />
              <span>{status}</span>
            </div>
          </div>
        </header>

        {error ? (
          <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="error-banner" role="alert">
              <XCircle size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          </div>
        ) : null}

        <div id="workspace-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </section>

      <nav className="mobile-nav" aria-label="移动端导航">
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
  const sortedAlerts = useMemo(
    () =>
      [...alerts].sort(
        (a, b) =>
          score(b.hotnessScore) - score(a.hotnessScore) ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
    [alerts]
  );
  const featured = sortedAlerts[0];
  const unreadCount = alerts.filter((alert) => alert.status === "unread").length;
  const readySources = sourcesHealth.filter((source) => source.ready).length;
  const highPriority = alerts.filter((alert) => score(alert.hotnessScore) >= 80 && score(alert.fakeRiskScore) <= 35).length;

  return (
    <motion.div className="page-route page-route-home" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <section className="command-hero">
        <div className="hero-copy">
          <span className="eyebrow-chip">
            <Sparkles size={14} aria-hidden="true" />
            AI Blogger Radar
          </span>
          <h2>第一时间抓住值得发的 AI 热点</h2>
          <p>
            多信源巡检、AI 可信度判断、内容角度提炼都在这里完成。打开页面就能知道：现在该写什么、该从哪个角度发、风险有多高。
          </p>
          <div className="hero-actions">
            <button type="button" className="primary-action" onClick={() => void onRunAll()} disabled={busy}>
              <RefreshCw size={17} aria-hidden="true" className={cn(busy && "animate-spin")} />
              立即巡检
            </button>
            <button type="button" className="secondary-action" onClick={() => void onRefresh()} disabled={busy}>
              <Wifi size={17} aria-hidden="true" />
              刷新情报
            </button>
            <Link className="ghost-action" to="/monitors">
              <Plus size={17} aria-hidden="true" />
              添加监控
            </Link>
          </div>
        </div>

        <div className="hero-radar" aria-label="情报雷达概览">
          <RadarConsole
            headline={featured?.title || "等待第一条可发布情报"}
            hotness={score(featured?.hotnessScore)}
            credibility={score(featured?.credibilityScore)}
          />
        </div>
      </section>

      <BentoGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="总热点" value={alerts.length} icon={<BellRing size={18} aria-hidden="true" />} />
        <MetricCard label="未读情报" value={unreadCount} icon={<Bell size={18} aria-hidden="true" />} tone="pink" />
        <MetricCard label="高优先级" value={highPriority} icon={<Zap size={18} aria-hidden="true" />} tone="amber" />
        <MetricCard
          label="可用信源"
          value={`${readySources}/${sourcesHealth.length || 3}`}
          icon={<ShieldCheck size={18} aria-hidden="true" />}
          tone="green"
        />
      </BentoGrid>

      {featured ? (
        <section className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
          <SpotlightAlert alert={featured} onMarkRead={onMarkRead} />
          <div className="grid content-start gap-4">
            <SectionHeading eyebrow="INTEL STREAM" title="最新情报流" action={`${monitors.length} 个监控在线`} />
            <BentoGrid className="md:grid-cols-2 xl:grid-cols-2">
              {sortedAlerts
                .filter((alert) => alert.id !== featured.id)
                .slice(0, 4)
                .map((alert) => (
                  <AlertCard key={alert.id} alert={alert} onMarkRead={onMarkRead} />
                ))}
            </BentoGrid>
          </div>
        </section>
      ) : (
        <EmptyIntel />
      )}

      {sortedAlerts.length > 5 ? (
        <section>
          <SectionHeading eyebrow="ARCHIVE" title="更多可追踪线索" action={`${sortedAlerts.length - 5} 条`} />
          <div className="mt-4 grid gap-3">
            {sortedAlerts.slice(5).map((alert) => (
              <CompactAlert key={alert.id} alert={alert} onMarkRead={onMarkRead} />
            ))}
          </div>
        </section>
      ) : null}
    </motion.div>
  );
}

function RadarConsole({
  headline,
  hotness,
  credibility
}: {
  headline: string;
  hotness: number;
  credibility: number;
}) {
  return (
    <div className="radar-console">
      <div className="radar-scope" aria-hidden="true">
        <span className="radar-ring radar-ring-one" />
        <span className="radar-ring radar-ring-two" />
        <span className="radar-sweep" />
        <span className="radar-blip radar-blip-one" />
        <span className="radar-blip radar-blip-two" />
        <span className="radar-blip radar-blip-three" />
      </div>
      <div className="radar-readout">
        <p className="text-xs font-bold uppercase tracking-[0.24em] text-cyan-200/70">Top Signal</p>
        <h3>{headline}</h3>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Readout label="热度" value={hotness} />
          <Readout label="可信度" value={credibility} />
        </div>
      </div>
    </div>
  );
}

function SpotlightAlert({ alert, onMarkRead }: { alert: Alert; onMarkRead: (id: string) => Promise<void> }) {
  return (
    <motion.article className="spotlight-card" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="eyebrow-chip eyebrow-chip-hot">
          <Target size={14} aria-hidden="true" />
          发布优先级最高
        </span>
        <span className={cn("status-dot", alert.status === "read" && "status-dot-muted")}>
          {alert.status === "read" ? "已读" : "未读"}
        </span>
      </div>
      <h2 className="mt-5 break-words text-2xl font-black leading-tight text-white sm:text-3xl">{alert.title}</h2>
      <p className="mt-4 text-sm leading-6 text-slate-300">{alert.summary}</p>

      {alert.contentAngle ? (
        <div className="angle-panel">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-fuchsia-200/70">内容角度</p>
          <p className="mt-2 text-sm leading-6 text-fuchsia-50">{alert.contentAngle}</p>
        </div>
      ) : null}

      <ScoreCluster alert={alert} />
      <AlertMeta alert={alert} />
      <AlertActions alert={alert} onMarkRead={onMarkRead} />
    </motion.article>
  );
}

function AlertCard({ alert, onMarkRead }: { alert: Alert; onMarkRead: (id: string) => Promise<void> }) {
  return (
    <BentoGridItem className={cn(alert.status === "unread" && "intel-card-unread")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2">
            <span className="tag">{sourceLabel(alert.sourceType)}</span>
            <span className={cn("tag", alert.status === "unread" && "tag-hot")}>
              {alert.status === "unread" ? "未读" : "已读"}
            </span>
          </div>
          <h3 className="mt-4 break-words text-lg font-black leading-snug text-white">{alert.title}</h3>
        </div>
        <span className="score-badge">{score(alert.hotnessScore)}</span>
      </div>
      <p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-400">{alert.summary}</p>
      {alert.contentAngle ? <p className="mt-3 text-sm font-semibold leading-6 text-cyan-100">{alert.contentAngle}</p> : null}
      <ScoreCluster alert={alert} compact />
      <AlertMeta alert={alert} compact />
      <AlertActions alert={alert} onMarkRead={onMarkRead} compact />
    </BentoGridItem>
  );
}

function CompactAlert({ alert, onMarkRead }: { alert: Alert; onMarkRead: (id: string) => Promise<void> }) {
  return (
    <article className="compact-alert">
      <div className="min-w-0">
        <div className="flex flex-wrap gap-2">
          <span className="tag">{sourceLabel(alert.sourceType)}</span>
          <span className="tag">热度 {score(alert.hotnessScore)}</span>
          <span className="tag">{formatTime(alert.publishedAt || alert.createdAt)}</span>
        </div>
        <h3 className="mt-2 break-words text-base font-black text-white">{alert.title}</h3>
        {alert.contentAngle ? <p className="mt-1 text-sm leading-6 text-cyan-100">{alert.contentAngle}</p> : null}
      </div>
      <AlertActions alert={alert} onMarkRead={onMarkRead} compact />
    </article>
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
  const [scope, setScope] = useState("AI 编程 / coding agent / 大模型更新");
  const [sources, setSources] = useState<SourceType[]>(["web", "twitter", "trusted"]);
  const [browserNotifications, setBrowserNotifications] = useState(true);
  const [emailNotifications, setEmailNotifications] = useState(false);
  const [threshold, setThreshold] = useState(70);

  function toggleSource(source: SourceType) {
    setSources((current) => (current.includes(source) ? current.filter((item) => item !== source) : [...current, source]));
  }

  async function submit() {
    await onCreate({
      keyword: keyword.trim(),
      scope: scope.trim(),
      sources,
      browserNotifications,
      emailNotifications,
      threshold
    });
  }

  return (
    <motion.div className="page-route page-route-monitors" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <PageIntro
        eyebrow="WATCH BUILDER"
        title="把值得追的关键词交给雷达"
        description="关键词决定要盯谁，监控范围是语境边界：它会进入搜索查询和 AI 判断提示词，帮助系统区分真正相关的更新与蹭热度、假冒或无关内容。"
      />

      <section className="control-surface">
        <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <div className="grid gap-4">
            <label className="field-label">
              监控关键词
              <input className="field" value={keyword} onChange={(event) => setKeyword(event.target.value)} />
            </label>
            <label className="field-label">
              监控范围 / 语境范围
              <input className="field" value={scope} onChange={(event) => setScope(event.target.value)} />
              <span className="helper-text">
                例如关键词是 Claude，范围填写“AI 编程 / coding agent”，系统会优先识别开发者相关更新，降低无关新闻和假冒内容权重。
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
                    <span className="flex items-center gap-2 font-black">
                      <Radio size={15} aria-hidden="true" />
                      {source.label}
                    </span>
                    <span className="text-xs leading-5 text-slate-400">{source.description}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="run-rule-panel">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-cyan-200/70">Signal Gate</p>
              <h3 className="mt-2 text-xl font-black text-white">只推真正值得看的变化</h3>
            </div>
            <label className="field-label">
              告警阈值：{threshold}
              <input
                className="threshold-slider"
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
              className="primary-action w-full"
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
        <SectionHeading eyebrow="WATCHLIST" title="当前监控队列" action={`${monitors.length} 个任务`} />
        <div className="mt-4 grid gap-3">
          {monitors.length === 0 ? (
            <EmptyPanel text="还没有监控项。先添加一个关键词，系统才会开始替你盯热点。" />
          ) : (
            monitors.map((monitor) => (
              <article key={monitor.id} className="monitor-row">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="break-words text-lg font-black text-white">{monitor.keyword}</h3>
                    <span className="tag">阈值 {monitor.threshold}</span>
                    {monitor.enabled ? <span className="tag tag-green">运行中</span> : <span className="tag">暂停</span>}
                  </div>
                  <p className="mt-2 break-words text-sm leading-6 text-slate-400">{monitor.scope || "全域监控"}</p>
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
    </motion.div>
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
    <motion.div className="page-route page-route-settings" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <PageIntro
        eyebrow="CONTROL ROOM"
        title="让判定、通知和信源保持在线"
        description="这里不暴露密钥，只管理模型选择、浏览器推送、邮件通知和信源健康。你负责选题和表达，系统负责把第一波变化推到你面前。"
      />

      <section className="control-surface">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <SectionHeading eyebrow="OPENROUTER" title="大模型切换" compact />
          <span className="tag tag-green">当前：{settings?.services.openRouterModel ?? selectedModel}</span>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {modelOptions.map((model) => (
            <button
              key={model.id}
              type="button"
              className={cn("model-option", selectedModel === model.id && "model-option-active")}
              aria-pressed={selectedModel === model.id}
              onClick={() => setSelectedModel(model.id)}
            >
              <span className="flex items-center gap-2 text-left text-base font-black text-white">
                <Cpu size={17} aria-hidden="true" />
                {model.label}
              </span>
              <span className="mt-3 block break-all text-left text-xs leading-5 text-slate-400">{model.id}</span>
              {model.id === defaultOpenRouterModel ? <span className="mt-3 inline-flex tag tag-green">默认</span> : null}
            </button>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button className="primary-action" type="button" disabled={busy} onClick={() => void onSaveModel(selectedModel)}>
            <Save size={17} aria-hidden="true" />
            保存模型
          </button>
          <span className="helper-text">仅允许使用已确认的四个模型，保存后会写入后端模型配置。</span>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
        <div className="control-surface">
          <SectionHeading eyebrow="PUSH" title="实时推送测试" compact />
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <button className="secondary-action" type="button" onClick={() => void onRequestPermission()}>
              <Bell size={17} aria-hidden="true" />
              浏览器权限：{permission}
            </button>
            <button className="secondary-action" type="button" disabled={busy || monitors.length === 0} onClick={() => void onSendTestAlert()}>
              <Send size={17} aria-hidden="true" />
              发送测试推送
            </button>
          </div>
        </div>

        <div className="control-surface">
          <SectionHeading eyebrow="SERVICE" title="服务状态" compact />
          <div className="mt-4 grid gap-3">
            <StatusRow label="OpenRouter" value={settings?.services.openRouterReady ? "已就绪" : "缺 Key 或模型"} ready={Boolean(settings?.services.openRouterReady)} />
            <StatusRow label="TwitterAPI.io" value={settings?.config.hasTwitterApiKey ? "已就绪" : "缺 Key"} ready={Boolean(settings?.config.hasTwitterApiKey)} />
            <StatusRow label="SMTP 邮件" value={settings?.services.emailReady ? "已就绪" : "未配置"} ready={Boolean(settings?.services.emailReady)} />
            <StatusRow label="SSE 连接" value={`${settings?.services.sseClients ?? 0} 个浏览器`} ready />
            <StatusRow label="巡检频率" value={`${settings?.config.checkIntervalMinutes ?? 60} 分钟`} ready />
          </div>
        </div>
      </section>

      <section className="control-surface">
        <SectionHeading eyebrow="SMTP" title="邮件通知配置" compact />
        <p className="mt-2 text-sm leading-6 text-slate-400">
          用于真正发送热点邮件。密码不会回显；如果已经保存过密码，留空会继续沿用旧密码。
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
              autoComplete="username"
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
              autoComplete="new-password"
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
              autoComplete="email"
              onChange={(event) => setEmailDraft((current) => ({ ...current, mailTo: event.target.value }))}
            />
          </label>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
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

      <section className="control-surface">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SectionHeading eyebrow="SOURCES" title="信息源健康" compact />
          <button className="small-action" type="button" onClick={() => void onRefresh()} disabled={busy}>
            <RefreshCw size={15} aria-hidden="true" />
            刷新
          </button>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {sourcesHealth.map((source) => (
            <div key={source.id} className="source-health-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-black text-white">{source.name}</p>
                  <p className="mt-1 text-sm leading-6 text-slate-400">{source.note}</p>
                </div>
                {source.ready ? (
                  <CheckCircle2 className="text-emerald-300" aria-label="已就绪" />
                ) : (
                  <XCircle className="text-rose-300" aria-label="未就绪" />
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </motion.div>
  );
}

function MetricCard({
  label,
  value,
  icon,
  tone = "cyan"
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  tone?: "cyan" | "pink" | "amber" | "green";
}) {
  return (
    <BentoGridItem className={cn("metric-card", `metric-card-${tone}`)}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">{label}</span>
        <span className="metric-icon">{icon}</span>
      </div>
      <strong className="mt-4 block text-3xl font-black text-white">{value}</strong>
    </BentoGridItem>
  );
}

function AlertMeta({ alert, compact = false }: { alert: Alert; compact?: boolean }) {
  return (
    <div className={cn("mt-4 flex flex-wrap gap-2 text-xs font-semibold text-slate-400", compact && "mt-3")}>
      <span className="meta-chip">
        <Search size={13} aria-hidden="true" />
        {alert.monitorKeyword || "关键词未知"}
      </span>
      <span className="meta-chip">
        <Clock3 size={13} aria-hidden="true" />
        {formatTime(alert.publishedAt || alert.createdAt)}
      </span>
      <span className="meta-chip">{alert.sourceName || sourceLabel(alert.sourceType)}</span>
      {alert.author ? <span className="meta-chip">{alert.author}</span> : null}
      {alert.tags?.slice(0, 3).map((tag) => (
        <span key={tag} className="meta-chip">
          #{tag}
        </span>
      ))}
    </div>
  );
}

function AlertActions({
  alert,
  onMarkRead,
  compact = false
}: {
  alert: Alert;
  onMarkRead: (id: string) => Promise<void>;
  compact?: boolean;
}) {
  return (
    <div className={cn("mt-5 flex flex-wrap gap-2", compact && "mt-3")}>
      <a className={compact ? "small-action" : "primary-action"} href={alert.url} target="_blank" rel="noreferrer">
        <ExternalLink size={15} aria-hidden="true" />
        打开原文
      </a>
      {alert.status === "unread" ? (
        <button className="secondary-action" type="button" onClick={() => void onMarkRead(alert.id)}>
          <CheckCircle2 size={15} aria-hidden="true" />
          标记已读
        </button>
      ) : null}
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

function Readout({ label, value }: { label: string; value: number }) {
  return (
    <div className="readout">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function PageIntro({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <section className="page-intro">
      <p className="text-xs font-bold uppercase tracking-[0.28em] text-cyan-200/70">{eyebrow}</p>
      <h2>{title}</h2>
      <p>{description}</p>
    </section>
  );
}

function SectionHeading({
  eyebrow,
  title,
  compact = false,
  action
}: {
  eyebrow: string;
  title: string;
  compact?: boolean;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-cyan-200/70">{eyebrow}</p>
        <h2 className={cn("font-black text-white", compact ? "mt-1 text-xl" : "mt-2 text-2xl")}>{title}</h2>
      </div>
      {action ? <span className="section-action">{action}</span> : null}
    </div>
  );
}

function StatusRow({ label, value, ready }: { label: string; value: ReactNode; ready: boolean }) {
  return (
    <div className="status-row">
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
  return <div className="empty-panel">{text}</div>;
}

function EmptyIntel() {
  return (
    <div className="empty-intel">
      <div>
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-lg border border-cyan-300/30 bg-cyan-300/10 text-cyan-100">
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

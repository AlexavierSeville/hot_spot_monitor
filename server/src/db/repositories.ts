import type { Alert, Candidate, Judgement, Monitor, SourceType } from "../types.js";
import { createId } from "../utils/id.js";
import { nowIso } from "../utils/time.js";
import { db } from "./connection.js";

type MonitorRow = Omit<Monitor, "sources" | "enabled" | "browserNotifications" | "emailNotifications"> & {
  sources: string;
  enabled: number;
  browserNotifications: number;
  emailNotifications: number;
};

type CandidateRow = Omit<Candidate, "metrics"> & {
  metricsJson: string;
};

type JudgementRow = Omit<Judgement, "tags" | "raw" | "shouldNotify"> & {
  tagsJson: string;
  rawJson: string;
  shouldNotify: number;
};

type AlertDetailRow = Alert & {
  sourceType?: SourceType;
  sourceName?: string;
  author?: string | null;
  publishedAt?: string | null;
  monitorKeyword?: string;
  monitorScope?: string;
  relevanceScore?: number;
  hotnessScore?: number;
  credibilityScore?: number;
  fakeRiskScore?: number;
  reason?: string;
  contentAngle?: string;
  tagsJson?: string;
};

function toMonitor(row: MonitorRow): Monitor {
  return {
    ...row,
    sources: JSON.parse(row.sources) as SourceType[],
    enabled: Boolean(row.enabled),
    browserNotifications: Boolean(row.browserNotifications),
    emailNotifications: Boolean(row.emailNotifications)
  };
}

function toCandidate(row: CandidateRow): Candidate {
  return {
    ...row,
    metrics: JSON.parse(row.metricsJson || "{}")
  };
}

function toJudgement(row: JudgementRow): Judgement {
  return {
    ...row,
    shouldNotify: Boolean(row.shouldNotify),
    tags: JSON.parse(row.tagsJson || "[]") as string[],
    raw: JSON.parse(row.rawJson || "{}")
  };
}

function toAlertDetail(row: AlertDetailRow): Alert {
  const { tagsJson, author, publishedAt, ...alert } = row;

  return {
    ...alert,
    author: author || undefined,
    publishedAt: publishedAt || undefined,
    tags: JSON.parse(tagsJson || "[]") as string[]
  };
}

export const monitorRepository = {
  list() {
    const rows = db
      .prepare("SELECT * FROM monitors ORDER BY createdAt DESC")
      .all() as MonitorRow[];
    return rows.map(toMonitor);
  },

  listEnabled() {
    const rows = db
      .prepare("SELECT * FROM monitors WHERE enabled = 1 ORDER BY createdAt DESC")
      .all() as MonitorRow[];
    return rows.map(toMonitor);
  },

  get(id: string) {
    const row = db.prepare("SELECT * FROM monitors WHERE id = ?").get(id) as MonitorRow | undefined;
    return row ? toMonitor(row) : undefined;
  },

  create(input: {
    keyword: string;
    scope?: string;
    sources: SourceType[];
    browserNotifications?: boolean;
    emailNotifications?: boolean;
    threshold?: number;
  }) {
    const timestamp = nowIso();
    const monitor: Monitor = {
      id: createId("mon"),
      keyword: input.keyword.trim(),
      scope: input.scope?.trim() || "",
      sources: input.sources,
      enabled: true,
      browserNotifications: input.browserNotifications ?? true,
      emailNotifications: input.emailNotifications ?? false,
      threshold: input.threshold ?? 70,
      createdAt: timestamp,
      updatedAt: timestamp
    };

    db.prepare(`
      INSERT INTO monitors (
        id, keyword, scope, sources, enabled, browserNotifications,
        emailNotifications, threshold, createdAt, updatedAt
      ) VALUES (
        @id, @keyword, @scope, @sources, @enabled, @browserNotifications,
        @emailNotifications, @threshold, @createdAt, @updatedAt
      )
    `).run({
      ...monitor,
      sources: JSON.stringify(monitor.sources),
      enabled: monitor.enabled ? 1 : 0,
      browserNotifications: monitor.browserNotifications ? 1 : 0,
      emailNotifications: monitor.emailNotifications ? 1 : 0
    });

    return monitor;
  },

  update(id: string, input: Partial<Omit<Monitor, "id" | "createdAt" | "updatedAt">>) {
    const existing = this.get(id);
    if (!existing) return undefined;

    const next: Monitor = {
      ...existing,
      ...input,
      keyword: input.keyword?.trim() || existing.keyword,
      scope: input.scope === undefined ? existing.scope : input.scope.trim(),
      updatedAt: nowIso()
    };

    db.prepare(`
      UPDATE monitors SET
        keyword = @keyword,
        scope = @scope,
        sources = @sources,
        enabled = @enabled,
        browserNotifications = @browserNotifications,
        emailNotifications = @emailNotifications,
        threshold = @threshold,
        updatedAt = @updatedAt
      WHERE id = @id
    `).run({
      ...next,
      sources: JSON.stringify(next.sources),
      enabled: next.enabled ? 1 : 0,
      browserNotifications: next.browserNotifications ? 1 : 0,
      emailNotifications: next.emailNotifications ? 1 : 0
    });

    return next;
  },

  delete(id: string) {
    return db.prepare("DELETE FROM monitors WHERE id = ?").run(id).changes > 0;
  }
};

export const candidateRepository = {
  insert(input: Candidate) {
    db.prepare(`
      INSERT OR IGNORE INTO candidates (
        id, monitorId, sourceType, sourceName, externalId, url, title,
        content, author, publishedAt, discoveredAt, metricsJson, dedupeKey
      ) VALUES (
        @id, @monitorId, @sourceType, @sourceName, @externalId, @url, @title,
        @content, @author, @publishedAt, @discoveredAt, @metricsJson, @dedupeKey
      )
    `).run({
      ...input,
      externalId: input.externalId || null,
      author: input.author || null,
      publishedAt: input.publishedAt || null,
      metricsJson: JSON.stringify(input.metrics || {})
    });

    return db.prepare("SELECT * FROM candidates WHERE monitorId = ? AND dedupeKey = ?")
      .get(input.monitorId, input.dedupeKey) as CandidateRow | undefined;
  },

  listRecent(limit = 50) {
    const rows = db
      .prepare("SELECT * FROM candidates ORDER BY discoveredAt DESC LIMIT ?")
      .all(limit) as CandidateRow[];
    return rows.map(toCandidate);
  }
};

export const judgementRepository = {
  create(input: Omit<Judgement, "id" | "createdAt">) {
    const judgement: Judgement = {
      ...input,
      id: createId("jud"),
      createdAt: nowIso()
    };

    db.prepare(`
      INSERT INTO judgements (
        id, candidateId, relevanceScore, hotnessScore, credibilityScore,
        fakeRiskScore, shouldNotify, reason, contentAngle, tagsJson, rawJson, createdAt
      ) VALUES (
        @id, @candidateId, @relevanceScore, @hotnessScore, @credibilityScore,
        @fakeRiskScore, @shouldNotify, @reason, @contentAngle, @tagsJson, @rawJson, @createdAt
      )
    `).run({
      ...judgement,
      shouldNotify: judgement.shouldNotify ? 1 : 0,
      tagsJson: JSON.stringify(judgement.tags),
      rawJson: JSON.stringify(judgement.raw)
    });

    return judgement;
  },

  get(id: string) {
    const row = db.prepare("SELECT * FROM judgements WHERE id = ?").get(id) as JudgementRow | undefined;
    return row ? toJudgement(row) : undefined;
  }
};

export const alertRepository = {
  create(input: Omit<Alert, "id" | "status" | "createdAt">) {
    const alert: Alert = {
      ...input,
      id: createId("alt"),
      status: "unread",
      createdAt: nowIso()
    };

    db.prepare(`
      INSERT OR IGNORE INTO alerts (
        id, monitorId, candidateId, judgementId, title, summary, url, status, createdAt
      ) VALUES (
        @id, @monitorId, @candidateId, @judgementId, @title, @summary, @url, @status, @createdAt
      )
    `).run(alert);

    const row = db.prepare("SELECT * FROM alerts WHERE candidateId = ?").get(input.candidateId) as Alert | undefined;
    return row;
  },

  list(limit = 100) {
    return db.prepare("SELECT * FROM alerts ORDER BY createdAt DESC LIMIT ?").all(limit) as Alert[];
  },

  listDetailed(limit = 100) {
    const rows = db.prepare(`
      SELECT
        a.*,
        c.sourceType,
        c.sourceName,
        c.author,
        c.publishedAt,
        m.keyword AS monitorKeyword,
        m.scope AS monitorScope,
        j.relevanceScore,
        j.hotnessScore,
        j.credibilityScore,
        j.fakeRiskScore,
        j.reason,
        j.contentAngle,
        j.tagsJson
      FROM alerts a
      LEFT JOIN candidates c ON c.id = a.candidateId
      LEFT JOIN judgements j ON j.id = a.judgementId
      LEFT JOIN monitors m ON m.id = a.monitorId
      ORDER BY a.createdAt DESC
      LIMIT ?
    `).all(limit) as AlertDetailRow[];

    return rows.map(toAlertDetail);
  },

  markRead(id: string) {
    return db.prepare("UPDATE alerts SET status = 'read' WHERE id = ?").run(id).changes > 0;
  },

  stats() {
    return db.prepare(`
      SELECT
        COUNT(*) AS totalAlerts,
        SUM(CASE WHEN status = 'unread' THEN 1 ELSE 0 END) AS unreadAlerts
      FROM alerts
    `).get() as { totalAlerts: number; unreadAlerts: number };
  }
};

export const deliveryRepository = {
  create(input: { alertId: string; channel: string; status: string; error?: string }) {
    db.prepare(`
      INSERT INTO notification_deliveries (id, alertId, channel, status, error, createdAt)
      VALUES (@id, @alertId, @channel, @status, @error, @createdAt)
    `).run({
      id: createId("ntf"),
      alertId: input.alertId,
      channel: input.channel,
      status: input.status,
      error: input.error || null,
      createdAt: nowIso()
    });
  }
};

import { db } from "./connection.js";

export function initializeSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS monitors (
      id TEXT PRIMARY KEY,
      keyword TEXT NOT NULL,
      scope TEXT NOT NULL DEFAULT '',
      sources TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      browserNotifications INTEGER NOT NULL DEFAULT 1,
      emailNotifications INTEGER NOT NULL DEFAULT 0,
      threshold INTEGER NOT NULL DEFAULT 70,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS candidates (
      id TEXT PRIMARY KEY,
      monitorId TEXT NOT NULL,
      sourceType TEXT NOT NULL,
      sourceName TEXT NOT NULL,
      externalId TEXT,
      url TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      author TEXT,
      publishedAt TEXT,
      discoveredAt TEXT NOT NULL,
      metricsJson TEXT NOT NULL DEFAULT '{}',
      dedupeKey TEXT NOT NULL,
      UNIQUE(monitorId, dedupeKey),
      FOREIGN KEY(monitorId) REFERENCES monitors(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS judgements (
      id TEXT PRIMARY KEY,
      candidateId TEXT NOT NULL,
      relevanceScore INTEGER NOT NULL,
      hotnessScore INTEGER NOT NULL,
      credibilityScore INTEGER NOT NULL,
      fakeRiskScore INTEGER NOT NULL,
      shouldNotify INTEGER NOT NULL,
      reason TEXT NOT NULL,
      contentAngle TEXT NOT NULL,
      tagsJson TEXT NOT NULL DEFAULT '[]',
      rawJson TEXT NOT NULL DEFAULT '{}',
      createdAt TEXT NOT NULL,
      FOREIGN KEY(candidateId) REFERENCES candidates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id TEXT PRIMARY KEY,
      monitorId TEXT NOT NULL,
      candidateId TEXT NOT NULL,
      judgementId TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      url TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'unread',
      createdAt TEXT NOT NULL,
      UNIQUE(candidateId),
      FOREIGN KEY(monitorId) REFERENCES monitors(id) ON DELETE CASCADE,
      FOREIGN KEY(candidateId) REFERENCES candidates(id) ON DELETE CASCADE,
      FOREIGN KEY(judgementId) REFERENCES judgements(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notification_deliveries (
      id TEXT PRIMARY KEY,
      alertId TEXT NOT NULL,
      channel TEXT NOT NULL,
      status TEXT NOT NULL,
      error TEXT,
      createdAt TEXT NOT NULL,
      FOREIGN KEY(alertId) REFERENCES alerts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_alerts_createdAt ON alerts(createdAt DESC);
    CREATE INDEX IF NOT EXISTS idx_candidates_monitor ON candidates(monitorId, discoveredAt DESC);
  `);
}


import {
  alertRepository,
  candidateRepository,
  judgementRepository,
  monitorRepository
} from "../db/repositories.js";
import type { Candidate, Monitor, RunMonitorResult } from "../types.js";
import { createDedupeKey } from "../utils/dedupe.js";
import { createId } from "../utils/id.js";
import { nowIso } from "../utils/time.js";
import { collectCandidates } from "../sources/index.js";
import { aiJudge } from "./aiJudge.js";
import { notificationService } from "./notificationService.js";

function toCandidate(monitor: Monitor, input: Omit<Candidate, "id" | "monitorId" | "discoveredAt" | "dedupeKey">): Candidate {
  return {
    ...input,
    id: createId("can"),
    monitorId: monitor.id,
    discoveredAt: nowIso(),
    dedupeKey: createDedupeKey({
      sourceType: input.sourceType,
      url: input.url,
      externalId: input.externalId,
      title: input.title,
      content: input.content
    })
  };
}

export const monitorRunner = {
  async runMonitor(monitor: Monitor): Promise<RunMonitorResult> {
    const sourceResults = await collectCandidates(monitor);
    const sourceErrors = sourceResults.flatMap((result) => (result.error ? [result.error] : []));
    let collected = 0;
    let inserted = 0;
    let judged = 0;
    let alerted = 0;

    for (const result of sourceResults) {
      for (const candidateInput of result.candidates) {
        collected += 1;
        const candidate = toCandidate(monitor, candidateInput);
        const insertedRow = candidateRepository.insert(candidate);
        if (!insertedRow || insertedRow.id !== candidate.id) continue;

        inserted += 1;
        const judgementOutput = await aiJudge.judge(candidate, monitor);
        const judgement = judgementRepository.create({
          candidateId: candidate.id,
          ...judgementOutput
        });
        judged += 1;

        if (judgement.shouldNotify) {
          const alert = alertRepository.create({
            monitorId: monitor.id,
            candidateId: candidate.id,
            judgementId: judgement.id,
            title: candidate.title,
            summary: judgement.reason || candidate.content.slice(0, 180),
            url: candidate.url
          });

          if (alert) {
            alerted += 1;
            await notificationService.dispatch(alert, monitor);
          }
        }
      }
    }

    return {
      monitorId: monitor.id,
      collected,
      inserted,
      judged,
      alerted,
      sourceErrors
    };
  },

  async runMonitorById(id: string) {
    const monitor = monitorRepository.get(id);
    if (!monitor) throw new Error("Monitor not found");
    return this.runMonitor(monitor);
  },

  async runEnabledMonitors() {
    const monitors = monitorRepository.listEnabled();
    const results: RunMonitorResult[] = [];
    for (const monitor of monitors) {
      results.push(await this.runMonitor(monitor));
    }
    return results;
  }
};


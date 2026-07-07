import { env } from "../config/env.js";
import { monitorRunner } from "./monitorRunner.js";
import { eventBroker } from "./eventBroker.js";

let timer: NodeJS.Timeout | undefined;
let running = false;

export const scheduler = {
  start() {
    if (timer) return;
    const intervalMs = Math.max(1, env.CHECK_INTERVAL_MINUTES) * 60 * 1000;
    timer = setInterval(() => {
      void this.run("scheduled");
    }, intervalMs);
    console.log(`Hotspot scheduler started: every ${env.CHECK_INTERVAL_MINUTES} minutes`);
  },

  stop() {
    if (timer) clearInterval(timer);
    timer = undefined;
  },

  async run(trigger: "manual" | "scheduled") {
    if (running) return { skipped: true, reason: "A run is already in progress" };
    running = true;
    eventBroker.publish("run_status", { status: "started", trigger, at: new Date().toISOString() });
    try {
      const results = await monitorRunner.runEnabledMonitors();
      eventBroker.publish("run_status", { status: "finished", trigger, results });
      return { skipped: false, results };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      eventBroker.publish("run_status", { status: "failed", trigger, error: message });
      throw error;
    } finally {
      running = false;
    }
  }
};


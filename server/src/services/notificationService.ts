import { alertRepository, deliveryRepository } from "../db/repositories.js";
import type { Alert, Monitor } from "../types.js";
import { emailService } from "./emailService.js";
import { eventBroker } from "./eventBroker.js";

export const notificationService = {
  async dispatch(alert: Alert, monitor: Monitor) {
    if (monitor.browserNotifications) {
      eventBroker.publish("alert", alert);
      deliveryRepository.create({ alertId: alert.id, channel: "browser", status: "sent" });
    }

    if (monitor.emailNotifications) {
      try {
        const result = await emailService.sendAlert(alert);
        deliveryRepository.create({
          alertId: alert.id,
          channel: "email",
          status: result.sent ? "sent" : "skipped",
          error: result.error
        });
      } catch (error) {
        deliveryRepository.create({
          alertId: alert.id,
          channel: "email",
          status: "failed",
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }
  },

  getStats() {
    return alertRepository.stats();
  }
};


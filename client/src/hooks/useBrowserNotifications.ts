import { useCallback, useState } from "react";
import type { Alert } from "../types";

export function useBrowserNotifications() {
  const [permission, setPermission] = useState(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission
  );

  const requestPermission = useCallback(async () => {
    if (typeof Notification === "undefined") return "unsupported";
    const result = await Notification.requestPermission();
    setPermission(result);
    return result;
  }, []);

  const notify = useCallback((alert: Alert) => {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const notification = new Notification(alert.title, {
      body: alert.summary,
      tag: alert.id
    });
    notification.onclick = () => {
      window.focus();
      window.open(alert.url, "_blank", "noopener,noreferrer");
    };
  }, []);

  return { permission, requestPermission, notify };
}


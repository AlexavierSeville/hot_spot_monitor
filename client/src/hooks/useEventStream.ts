import { useEffect } from "react";
import type { Alert } from "../types";

type Handlers = {
  onAlert: (alert: Alert) => void;
  onRunStatus: (payload: unknown) => void;
};

export function useEventStream({ onAlert, onRunStatus }: Handlers) {
  useEffect(() => {
    const source = new EventSource("/events");

    source.addEventListener("alert", (event) => {
      onAlert(JSON.parse((event as MessageEvent).data) as Alert);
    });

    source.addEventListener("run_status", (event) => {
      onRunStatus(JSON.parse((event as MessageEvent).data));
    });

    return () => source.close();
  }, [onAlert, onRunStatus]);
}


import type { Response } from "express";

type EventPayload = Record<string, unknown>;

type Client = {
  id: string;
  response: Response;
};

const clients = new Map<string, Client>();

function writeEvent(response: Response, event: string, payload: EventPayload) {
  response.write(`event: ${event}\n`);
  response.write(`data: ${JSON.stringify(payload)}\n\n`);
}

export const eventBroker = {
  connect(id: string, response: Response) {
    response.setHeader("Content-Type", "text/event-stream");
    response.setHeader("Cache-Control", "no-cache");
    response.setHeader("Connection", "keep-alive");
    response.setHeader("X-Accel-Buffering", "no");
    response.flushHeaders?.();

    clients.set(id, { id, response });
    writeEvent(response, "connected", { id, connectedAt: new Date().toISOString() });

    const keepAlive = setInterval(() => {
      response.write(": keep-alive\n\n");
    }, 25000);

    response.on("close", () => {
      clearInterval(keepAlive);
      clients.delete(id);
    });
  },

  publish(event: string, payload: EventPayload) {
    for (const client of clients.values()) {
      writeEvent(client.response, event, payload);
    }
  },

  count() {
    return clients.size;
  }
};


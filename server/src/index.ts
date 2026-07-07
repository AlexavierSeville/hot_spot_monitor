import { env } from "./config/env.js";
import { initializeSchema } from "./db/schema.js";
import { createApp } from "./app.js";
import { scheduler } from "./services/scheduler.js";

initializeSchema();

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`Hot Spot Monitor API listening on http://localhost:${env.PORT}`);
  scheduler.start();
});


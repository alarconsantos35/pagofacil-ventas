import { buildApp } from "./app.js";
import { startReconciliationJob } from "./lib/reconciliation-job.js";

const app = await buildApp();
startReconciliationJob();

app
  .listen({ port: 3000, host: "0.0.0.0" })
  .then(() => app.log.info("API escuchando en :3000"))
  .catch((err) => {
    app.log.error(err);
    process.exit(1);
  });

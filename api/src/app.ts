import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { productsRoutes } from "./modules/products/routes.js";
import { ordersRoutes } from "./modules/orders/routes.js";
import { webhooksRoutes } from "./modules/webhooks/routes.js";
import { authRoutes } from "./modules/auth/routes.js";
import { transactionsRoutes } from "./modules/transactions/routes.js";

export async function buildApp() {
  const app = Fastify({ logger });

  await app.register(helmet);
  await app.register(cors, { origin: env.WEB_ORIGIN });
  await app.register(rateLimit, { max: 100, timeWindow: "1 minute" });

  app.setErrorHandler((err, _req, reply) => {
    logger.error({ err }, "unhandled_error");
    reply.code(err.statusCode ?? 500).send({
      code: err.code ?? "internal_error",
      message: err.message ?? "Error interno",
    });
  });

  await app.register(productsRoutes);
  await app.register(ordersRoutes);
  await app.register(webhooksRoutes);
  await app.register(authRoutes);
  await app.register(transactionsRoutes);

  return app;
}

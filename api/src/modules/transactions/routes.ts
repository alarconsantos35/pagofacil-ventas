import type { FastifyInstance } from "fastify";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";

function requireBearer(req: { headers: Record<string, unknown> }): boolean {
  const header = String(req.headers.authorization ?? "");
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return false;
  try {
    jwt.verify(token, env.INTERNAL_API_SECRET);
    return true;
  } catch {
    return false;
  }
}

// Mapea nuestro OrderStatus interno al vocabulario que pide el documento de PagoFacil.
function toExternalStatus(status: string): string {
  if (status === "PAID" || status === "INVOICED") return "PAID";
  if (status === "CANCELED") return "CANCELED";
  return "PENDING";
}

export async function transactionsRoutes(app: FastifyInstance) {
  app.post(
    "/api/v1/transactions/query",
    {
      config: {
        rateLimit: { max: 30, timeWindow: "1 minute" },
      },
      schema: {
        body: {
          type: "object",
          properties: {
            transactionId: { type: "string" },
            externalTransactionId: { type: "string" },
          },
        },
      },
    },
    async (req, reply) => {
      if (!requireBearer(req)) {
        return reply.code(401).send({ code: "unauthorized", message: "Token invalido o ausente" });
      }

      const { transactionId, externalTransactionId } = req.body as {
        transactionId?: string;
        externalTransactionId?: string;
      };
      if (!transactionId && !externalTransactionId) {
        return reply
          .code(422)
          .send({ code: "missing_identifier", message: "Se requiere transactionId o externalTransactionId" });
      }

      // transactionId = id de nuestra orden (la empresa integradora); externalTransactionId
      // = id de transaccion de PagoFacil (guardado en Payment.pagofacilTransactionId).
      const order = await prisma.order.findFirst({
        where: {
          OR: [
            transactionId ? { id: transactionId } : undefined,
            externalTransactionId ? { payment: { pagofacilTransactionId: externalTransactionId } } : undefined,
          ].filter(Boolean) as object[],
        },
        include: { payment: true },
      });

      if (!order) {
        return reply.send({ message: "Transaction retrieved successfully.", data: null });
      }

      if (
        transactionId &&
        externalTransactionId &&
        (order.id !== transactionId || order.payment?.pagofacilTransactionId !== externalTransactionId)
      ) {
        return reply.code(409).send({
          code: "identifier_conflict",
          message: "transactionId y externalTransactionId no corresponden a la misma transaccion",
        });
      }

      return reply.send({
        message: "Transaction retrieved successfully.",
        data: {
          transactionId: order.id,
          externalTransactionId: order.payment?.pagofacilTransactionId ?? null,
          status: toExternalStatus(order.status),
          amount: Number(order.totalAmount),
          currency: order.currency,
          paymentMethod: "QR",
          createdAt: order.createdAt.toISOString(),
          confirmedAt: order.paidAt ? order.paidAt.toISOString() : null,
        },
      });
    },
  );
}

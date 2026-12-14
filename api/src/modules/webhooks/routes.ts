import type { FastifyInstance } from "fastify";
import { prisma } from "../../lib/prisma.js";
import { confirmOrderPaid, hashPayload } from "../payments/service.js";

interface PagoFacilCallback {
  PedidoID: string;
  Fecha: string;
  Hora: string;
  MetodoPago: string;
  Estado: string;
}

export async function webhooksRoutes(app: FastifyInstance) {
  app.post("/webhooks/pagofacil", async (req, reply) => {
    const payload = req.body as PagoFacilCallback;
    const payloadHash = hashPayload(payload);

    // Descarta callbacks repetidos (reintentos de PagoFacil) sin reprocesar la orden.
    const existing = await prisma.webhookEvent.findUnique({ where: { payloadHash } });
    if (!existing) {
      await prisma.webhookEvent.create({ data: { source: "pagofacil", payloadHash } });
      if (payload?.PedidoID) {
        await confirmOrderPaid(payload.PedidoID);
      }
    }

    // Respuesta exacta que exige el documento de PagoFacil para dar por recibida la notificacion.
    return reply.send({ error: 0, status: 1, message: "Recibido", values: true });
  });
}

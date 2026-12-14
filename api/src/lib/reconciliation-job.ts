import { prisma } from "./prisma.js";
import { logger } from "./logger.js";
import { confirmOrderPaid } from "../modules/payments/service.js";

// Respaldo si el callback de PagoFacil nunca llega: reconsulta periodicamente
// las ordenes PENDING que ya tienen un QR generado.
export function startReconciliationJob(intervalMs = 60_000): NodeJS.Timeout {
  return setInterval(async () => {
    const pending = await prisma.order.findMany({
      where: { status: "PENDING", payment: { isNot: null } },
      select: { id: true },
    });
    for (const order of pending) {
      try {
        await confirmOrderPaid(order.id);
      } catch (err) {
        logger.error({ orderId: order.id, err }, "reconciliation_job_error");
      }
    }
  }, intervalMs);
}

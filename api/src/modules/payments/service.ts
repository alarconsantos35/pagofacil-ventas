import { createHash } from "node:crypto";
import { prisma } from "../../lib/prisma.js";
import { logger } from "../../lib/logger.js";
import { PAGOFACIL_PAID_STATUS, queryTransaction } from "../../integrations/pagofacil/client.js";
import { emitirFacturaOnlineMultisector } from "../../integrations/facturatech/client.js";
import { env } from "../../config/env.js";

export function hashPayload(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export type ConfirmResult =
  | { ok: true; alreadyProcessed: true }
  | { ok: true; alreadyProcessed: false }
  | { ok: false; reason: string };

// Punto central de seguridad: nunca confiamos en el callback por si solo.
// Siempre reconfirmamos con /query-transaction antes de mover el estado de la orden.
export async function confirmOrderPaid(orderId: string): Promise<ConfirmResult> {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { payment: true } });
  if (!order) return { ok: false, reason: "order_not_found" };
  if (order.status !== "PENDING") return { ok: true, alreadyProcessed: true };

  const remote = await queryTransaction(orderId);
  if (remote.paymentStatus !== PAGOFACIL_PAID_STATUS) {
    // PAGOFACIL_PAID_STATUS sigue sin confirmar (ver TODO en pagofacil/client.ts).
    // Logueamos el valor real para poder confirmarlo con la primera transaccion de
    // prueba real que la empresa envie, sin esperar que ellos nos den el numero.
    logger.warn(
      { orderId, remotePaymentStatus: remote.paymentStatus, expected: PAGOFACIL_PAID_STATUS },
      "pagofacil_status_mismatch",
    );
    return { ok: false, reason: `remote_status_${remote.paymentStatus}` };
  }
  if (Number(remote.amount) !== Number(order.totalAmount)) {
    logger.error({ orderId, remoteAmount: remote.amount, orderAmount: order.totalAmount }, "amount_mismatch");
    return { ok: false, reason: "amount_mismatch" };
  }

  // Transicion atomica: solo una llamada concurrente gana la carrera.
  const updated = await prisma.order.updateMany({
    where: { id: orderId, status: "PENDING" },
    data: { status: "PAID", paidAt: new Date() },
  });
  if (updated.count === 0) return { ok: true, alreadyProcessed: true };

  await prisma.payment.update({
    where: { orderId },
    data: { status: "PAID", confirmedAt: new Date() },
  });

  await tryEmitInvoice(orderId);
  return { ok: true, alreadyProcessed: false };
}

async function tryEmitInvoice(orderId: string): Promise<void> {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return;

  const now = new Date();
  const fechaEmision = now.toISOString().slice(0, 10);
  const horaEmision = now.toISOString().slice(11, 23);
  const numeroFactura = Math.floor(Date.now() / 1000); // TODO: usar correlativo real por punto de venta

  // Endpoint multisector (ver emitirFacturaOnlineMultisector): confirmado contra
  // el sandbox real 2026-12-21 que es el unico camino aceptado por SIAT para el
  // sector 35 (Compra Venta Bonificaciones), con ActividadEconomica vacia en
  // tcEmpresa y tipo de documento identidad = CI (no NIT ficticio).
  try {
    const result = await emitirFacturaOnlineMultisector({
      nit: env.FACTURATECH_NIT,
      tipoDocumentoSector: env.FACTURATECH_DOC_SECTOR,
      codigoProductoSiat: env.FACTURATECH_DEFAULT_CODIGO_PRODUCTO_SIAT,
      factura: {
        nitEmisor: env.FACTURATECH_NIT,
        razonSocialEmisor: env.FACTURATECH_RAZON_SOCIAL,
        municipio: env.FACTURATECH_LOCALIDAD,
        telefono: env.FACTURATECH_TELEFONOS,
        numeroFactura,
        codigoSucursal: env.FACTURATECH_CODIGO_SUCURSAL,
        direccion: env.FACTURATECH_DIRECCION,
        codigoPuntoVenta: env.FACTURATECH_CODIGO_PUNTO_VENTA,
        fechaEmision,
        horaEmision,
        nombreRazonSocial: order.customerName,
        codigoTipoDocumentoIdentidad: order.docType,
        numeroDocumento: order.docNumber,
        complemento: "",
        codigoCliente: order.id,
        codigoMetodoPago: 1,
        numeroTarjeta: "",
        montoTotal: Number(order.totalAmount),
        montoTotalSujetoIva: Number(order.totalAmount),
        codigoMoneda: 1,
        tipoCambio: 1,
        montoGiftCard: 0,
        descuentoAdicional: 0,
        codigoExcepcion: 0,
        usuario: "SISTEMA",
        sector: env.FACTURATECH_DOC_SECTOR,
        correoCliente: order.email,
      },
      detalle: order.items.map((it) => ({
        codigoProducto: it.productId,
        actividadEconomica: env.FACTURATECH_DEFAULT_ACTIVIDAD_ECONOMICA,
        codigoProductoSiat: env.FACTURATECH_DEFAULT_CODIGO_PRODUCTO_SIAT,
        descripcion: it.productId,
        cantidad: it.quantity,
        unidadMedida: 57,
        precioUnitario: Number(it.unitPrice),
        montoDescuento: 0,
        subTotal: Number(it.subtotal),
        numeroSerie: "",
        numeroImei: "",
      })),
    });

    await prisma.$transaction([
      prisma.invoice.create({
        data: {
          orderId,
          cuf: result.CUF,
          numeroFactura: String(numeroFactura),
          status: "ISSUED",
          sector: env.FACTURATECH_DOC_SECTOR,
        },
      }),
      prisma.order.update({ where: { id: orderId }, data: { status: "INVOICED" } }),
    ]);
  } catch (err) {
    logger.error({ orderId, err }, "invoice_emission_failed");
    await prisma.order.update({ where: { id: orderId }, data: { status: "INVOICE_ERROR" } });
  }
}

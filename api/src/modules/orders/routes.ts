import type { FastifyInstance } from "fastify";
import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { generateQr } from "../../integrations/pagofacil/client.js";
import { obtenerFacturaDigital } from "../../integrations/facturatech/client.js";
import { priceOrderItems } from "./pricing.js";

const createOrderSchema = {
  body: {
    type: "object",
    required: ["customerName", "docType", "docNumber", "email", "phoneNumber", "items"],
    properties: {
      customerName: { type: "string", minLength: 1 },
      docType: { type: "integer" },
      docNumber: { type: "string", minLength: 1 },
      email: { type: "string", format: "email" },
      phoneNumber: { type: "string", minLength: 1 },
      items: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          required: ["productId", "quantity"],
          properties: {
            productId: { type: "string" },
            quantity: { type: "integer", minimum: 1 },
          },
        },
      },
    },
  },
};

export async function ordersRoutes(app: FastifyInstance) {
  app.post("/orders", { schema: createOrderSchema }, async (req, reply) => {
    const body = req.body as {
      customerName: string;
      docType: number;
      docNumber: string;
      email: string;
      phoneNumber: string;
      items: Array<{ productId: string; quantity: number }>;
    };

    const productIds = body.items.map((i) => i.productId);
    const products = await prisma.product.findMany({ where: { id: { in: productIds }, active: true } });
    if (products.length !== new Set(productIds).size) {
      return reply.code(422).send({ code: "invalid_product", message: "Uno o mas productos no existen" });
    }

    // El monto SIEMPRE se calcula aqui, desde el precio guardado en la BD.
    // El cliente nunca manda un "amount": si lo mandara, se ignora.
    const { items: itemsData, totalAmount } = priceOrderItems(
      body.items,
      products.map((p) => ({ id: p.id, price: Number(p.price) })),
    );

    const order = await prisma.order.create({
      data: {
        customerName: body.customerName,
        docType: body.docType,
        docNumber: body.docNumber,
        email: body.email,
        phoneNumber: body.phoneNumber,
        totalAmount,
        items: { create: itemsData.map((it) => ({ ...it })) },
      },
      include: { items: true },
    });

    return reply.code(201).send({ ...order, totalAmount: Number(order.totalAmount) });
  });

  app.post("/orders/:id/pay", async (req, reply) => {
    const { id } = req.params as { id: string };
    const order = await prisma.order.findUnique({ where: { id }, include: { items: true, payment: true } });
    if (!order) return reply.code(404).send({ code: "not_found", message: "Orden no encontrada" });
    if (order.status !== "PENDING") {
      return reply.code(409).send({ code: "invalid_state", message: `La orden esta en estado ${order.status}` });
    }

    // Idempotente: si ya se genero un QR para esta orden, devolvemos el mismo
    // en vez de pedirle a PagoFacil una nueva transaccion.
    if (order.payment?.qrData) {
      return order.payment.qrData;
    }

    const qr = await generateQr({
      clientName: order.customerName,
      documentType: order.docType,
      documentId: order.docNumber,
      phoneNumber: order.phoneNumber,
      email: order.email,
      paymentNumber: order.id,
      amount: Number(order.totalAmount),
      currency: 2,
      clientCode: order.id,
      callbackUrl: `${env.PUBLIC_BASE_URL}/webhooks/pagofacil`,
      orderDetail: order.items.map((it, idx) => ({
        serial: idx + 1,
        product: it.productId,
        quantity: it.quantity,
        price: Number(it.unitPrice),
        discount: 0,
        total: Number(it.subtotal),
      })),
    });

    try {
      await prisma.payment.create({
        data: {
          orderId: order.id,
          pagofacilTransactionId: String(qr.transactionId),
          status: "PENDING",
          amount: order.totalAmount,
          qrData: qr as unknown as object,
        },
      });
    } catch (err) {
      // Dos POST /pay casi simultaneos (doble click, doble efecto de React) pueden
      // pasar el chequeo "order.payment?.qrData" antes de que el primero termine de
      // escribir. El segundo pierde la carrera por la unique constraint en orderId:
      // devolvemos el QR que SI quedo guardado en vez de un 500.
      if ((err as { code?: string }).code === "P2002") {
        const existing = await prisma.payment.findUnique({ where: { orderId: order.id } });
        if (existing?.qrData) return existing.qrData;
      }
      throw err;
    }

    return qr;
  });

  app.get("/orders/:id/status", async (req, reply) => {
    const { id } = req.params as { id: string };
    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) return reply.code(404).send({ code: "not_found", message: "Orden no encontrada" });
    return { id: order.id, status: order.status };
  });

  app.get("/orders/:id/invoice", async (req, reply) => {
    const { id } = req.params as { id: string };
    const order = await prisma.order.findUnique({ where: { id }, include: { invoice: true } });
    if (!order?.invoice) {
      return reply.code(404).send({ code: "not_found", message: "Factura no disponible todavia" });
    }
    const digital = await obtenerFacturaDigital(order.invoice.cuf);
    const pdf = Buffer.from(digital.FacturaPDF, "base64");
    reply.header("Content-Type", "application/pdf");
    reply.header("Content-Disposition", `attachment; filename="factura-${order.invoice.numeroFactura}.pdf"`);
    return reply.send(pdf);
  });
}

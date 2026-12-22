import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("../src/config/env.js", () => ({
  env: {
    FACTURATECH_NIT: "1",
    FACTURATECH_RAZON_SOCIAL: "x",
    FACTURATECH_LOCALIDAD: "x",
    FACTURATECH_TELEFONOS: "x",
    FACTURATECH_CODIGO_SUCURSAL: 0,
    FACTURATECH_DIRECCION: "x",
    FACTURATECH_CODIGO_PUNTO_VENTA: 0,
    FACTURATECH_DOC_SECTOR: 1,
    FACTURATECH_CREDENCIAL_ASOCIACION: "x",
    FACTURATECH_DEFAULT_CODIGO_PRODUCTO_SIAT: "x",
  },
}));

const order = {
  id: "order-1",
  status: "PENDING",
  totalAmount: { toString: () => "10", valueOf: () => 10 } as unknown as number,
  items: [],
  payment: { orderId: "order-1" },
};

const updateManyMock = vi.fn();
const findUniqueMock = vi.fn();
const paymentUpdateMock = vi.fn();

vi.mock("../src/lib/prisma.js", () => ({
  prisma: {
    order: {
      findUnique: (...args: unknown[]) => findUniqueMock(...args),
      updateMany: (...args: unknown[]) => updateManyMock(...args),
      update: vi.fn(),
    },
    payment: { update: (...args: unknown[]) => paymentUpdateMock(...args) },
    invoice: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

const queryTransactionMock = vi.fn();
vi.mock("../src/integrations/pagofacil/client.js", () => ({
  queryTransaction: (...args: unknown[]) => queryTransactionMock(...args),
  PAGOFACIL_PAID_STATUS: 2,
}));

vi.mock("../src/integrations/facturatech/client.js", () => ({
  emitirFacturaOnlineMultisector: vi.fn().mockRejectedValue(new Error("not needed in this test")),
}));

const { confirmOrderPaid } = await import("../src/modules/payments/service.js");

describe("confirmOrderPaid (idempotencia del callback)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("un callback falso (query-transaction != pagado) NO cambia la orden", async () => {
    findUniqueMock.mockResolvedValue({ ...order, totalAmount: 10 });
    queryTransactionMock.mockResolvedValue({ paymentStatus: 1, amount: "10" });

    const result = await confirmOrderPaid("order-1");

    expect(result.ok).toBe(false);
    expect(updateManyMock).not.toHaveBeenCalled();
  });

  it("dos callbacks iguales solo procesan la orden una vez", async () => {
    findUniqueMock.mockResolvedValue({ ...order, totalAmount: 10 });
    queryTransactionMock.mockResolvedValue({ paymentStatus: 2, amount: "10" });
    updateManyMock.mockResolvedValueOnce({ count: 1 }); // primera llamada gana la carrera

    await confirmOrderPaid("order-1");
    expect(updateManyMock).toHaveBeenCalledTimes(1);

    // segunda llamada: la orden ya no esta PENDING
    findUniqueMock.mockResolvedValue({ ...order, status: "PAID", totalAmount: 10 });
    const second = await confirmOrderPaid("order-1");

    expect(second).toEqual({ ok: true, alreadyProcessed: true });
    expect(updateManyMock).toHaveBeenCalledTimes(1);
  });
});

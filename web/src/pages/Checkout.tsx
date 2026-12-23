import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../lib/api";

interface QrResult {
  qrBase64: string;
  expirationDate: string;
}

export function Checkout() {
  const { orderId } = useParams<{ orderId: string }>();
  const [qr, setQr] = useState<QrResult | null>(null);
  const [status, setStatus] = useState("PENDING");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId) return;
    api
      .payOrder(orderId)
      .then((res) => setQr(res as QrResult))
      .catch((e) => setError((e as Error).message));
  }, [orderId]);

  useEffect(() => {
    // Seguimos consultando en PAID (no solo en PENDING): la factura se emite
    // en segundo plano despues de confirmar el pago, asi que la pantalla debe
    // seguir refrescando hasta llegar a un estado final (INVOICED/INVOICE_ERROR/CANCELED).
    if (!orderId || status === "INVOICED" || status === "INVOICE_ERROR" || status === "CANCELED") return;
    const interval = setInterval(() => {
      api
        .orderStatus(orderId)
        .then((res) => setStatus(res.status))
        .catch(() => {});
    }, 5000);
    return () => clearInterval(interval);
  }, [orderId, status]);

  return (
    <div className="max-w-md mx-auto p-6 text-center">
      <h1 className="text-2xl font-semibold mb-4">Pagar con QR</h1>

      {error && <p className="text-red-600">{error}</p>}

      {!qr && !error && <p>Generando QR...</p>}

      {qr && status === "PENDING" && (
        <>
          <img
            src={`data:image/png;base64,${qr.qrBase64}`}
            alt="Código QR de pago"
            className="mx-auto border rounded-lg"
          />
          <p className="text-gray-600 mt-2">Escanea con tu app bancaria. Expira: {qr.expirationDate}</p>
          <p className="text-sm text-gray-400 mt-1">Verificando el pago automáticamente...</p>
        </>
      )}

      {(status === "PAID" || status === "INVOICED" || status === "INVOICE_ERROR") && (
        <div>
          <p className="text-green-600 font-semibold mb-3">¡Pago confirmado!</p>
          {status === "INVOICED" && (
            <a
              href={`/api/orders/${orderId}/invoice`}
              className="bg-blue-600 text-white rounded px-4 py-2 inline-block"
            >
              Descargar factura
            </a>
          )}
          {status === "PAID" && <p className="text-gray-500">Emitiendo factura...</p>}
          {status === "INVOICE_ERROR" && (
            <p className="text-red-600">
              Hubo un problema al emitir la factura. El pago quedó registrado; contactanos para generarla.
            </p>
          )}
        </div>
      )}

      {status === "CANCELED" && <p className="text-red-600">El pago fue cancelado o expiró.</p>}
    </div>
  );
}

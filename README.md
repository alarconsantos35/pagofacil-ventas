# Tienda demo - Pago QR PagoFácil + Factura FacturaTech

Prueba técnica: tienda simple (catálogo, carrito, checkout) con pago por QR vía
**PagoFácil** y emisión automática de factura electrónica vía **FacturaTech** al
confirmarse el pago.

## Stack
- **API:** Node 20, Fastify, TypeScript, Prisma, PostgreSQL.
- **Web:** React + Vite + Tailwind.
- **Tests:** Vitest.

## Cómo levantarlo

1. Copiar `.env.example` a `.env` y completar credenciales (ver abajo).
2. Base de datos:
   ```
   docker compose up -d db
   cd api && npm install && npx prisma migrate dev && npm run db:seed
   ```
3. API:
   ```
   cd api && npm run dev
   ```
4. Web:
   ```
   cd web && npm install && npm run dev
   ```
5. Túnel público para el callback de PagoFácil (necesario porque su sandbox llama a
   tu `callbackUrl` desde internet):
   ```
   cloudflared tunnel --url http://localhost:3000
   ```
   Poner esa URL en `PUBLIC_BASE_URL` del `.env` y reiniciar la API.

## Flujo
```
Cliente -> Carrito -> "Pagar"
  API: crea Order (PENDING), monto calculado en el servidor desde el precio en BD
  API -> PagoFácil /login (headers, token cacheado) -> /generate-qr (paymentNumber = order.id)
  Front: muestra el QR, consulta /orders/:id/status cada 5s
Cliente paga con su app del banco
  PagoFácil -> POST {PUBLIC_BASE_URL}/webhooks/pagofacil
  API: NO confía en el callback. Confirma con /query-transaction, valida monto y estado
  Si coincide -> Order = PAID (transición atómica, idempotente)
  API -> FacturaTech /api/login -> emitirfacturaonline -> guarda CUF -> Order = INVOICED
  Front: botón "Descargar factura" -> GET /orders/:id/invoice (PDF)
Respaldo: un job interno reconsulta cada 60s las órdenes PENDING con QR generado,
por si el callback nunca llega.
```

## Decisiones técnicas relevantes
- PagoFácil envía las credenciales de login por headers HTTP, no por body JSON,
  aunque el PDF las muestra en un bloque de código que a simple vista parece JSON
  (está bajo el título "Usage Example (Header)").
- PagoFácil tiene whitelist de IP en su sandbox: hay que pedirles que autoricen la
  IP pública (o la del túnel) antes de poder generar un QR real.
- El servicio `/api/v1/transactions/query` que expone esta API existe porque el PDF de
  PagoFácil (sección "Required Transaction Status Query Service") lo exige a toda
  empresa integradora, para que ellos puedan reconciliar transacciones.
- El formato de FacturaTech (campos separados por `ß`, fin de registro `þ`, y
  `CodigoProducto¦ActividadEconomica¦CodigoProductoSiat` en el detalle) se arma en
  `api/src/integrations/facturatech/serializer.ts`, pasando cada valor por
  `sanitizeField()` antes de concatenar, para que un dato de usuario no pueda romper
  el formato ni inyectar un campo o fila falsa.

Más detalle sobre discrepancias entre los PDFs y los sandboxes reales en
`docs/HALLAZGOS_APIS.md`.

## Pendiente (bloqueado por datos de la empresa)
- Habilitar ante el SIAT el documento sector 1 para el NIT configurado: sin esto,
  FacturaTech no emite ninguna factura (`CodigoError940`).
- Confirmar el código numérico de `paymentStatus` = pagado en PagoFácil (el sandbox
  no tiene forma de simular un pago aprobado).

## Tests
```
cd api && npm test
```
Cubren: `sanitizeField`, el serializador de FacturaTech, el cálculo del monto desde
la BD (ignorando cualquier "amount" del cliente), y la idempotencia del webhook de
PagoFácil.

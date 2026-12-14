# Seguridad

Hallazgos sobre las dos APIs externas (PagoFácil y FacturaTech) y cómo se resuelven
en este código.

| # | Hallazgo | Riesgo | Solución en el código |
|---|---|---|---|
| 1 | El callback de PagoFácil no está firmado (sin HMAC ni firma alguna) | Cualquiera que adivine/descubra la URL del callback puede mandar un POST falso marcando una orden como pagada | `webhooks/routes.ts` nunca confía en el body del callback: solo usa `PedidoID` para saber *qué* orden revisar, y `payments/service.ts` siempre reconfirma con `/query-transaction` antes de tocar el estado |
| 2 | El monto es manipulable si el cliente lo manda | Un atacante podría pagar Bs 0.01 por un carrito de Bs 500 | `orders/pricing.ts`: el total se calcula desde `Product.price` en la BD; el endpoint `POST /orders` ni siquiera acepta un campo `amount` en el body |
| 3 | Inyección con los separadores de FacturaTech (`ß`, `þ`, `¦`) | Un nombre de cliente o producto con esos caracteres rompe el parseo del lado de FacturaTech o permite inyectar un campo/fila falsa | `integrations/facturatech/sanitize.ts`: `sanitizeField()` quita esos 3 caracteres y saltos de línea en cada valor antes de serializar (ver tests en `api/test/sanitize.test.ts`) |
| 4 | Mismo ambiente para pruebas y producción | Emitir facturas de prueba contra el SIAT real por error | `FACTURATECH_ENV` y `PAGOFACIL_ENV` son obligatorios en `.env` y la app **no arranca** si alguno vale `"prod"` (`config/env.ts`) — este proyecto es solo de pruebas |
| 5 | `anularfactura` de FacturaTech devuelve `"error": 0` incluso cuando la anulación falló (así lo muestra el propio ejemplo de "Caso de Error" del manual v1.2.0) | El sistema podría creer que una factura fue anulada sin estarlo | `integrations/facturatech/client.ts`: `anularFactura()` nunca confía en la respuesta; cualquier anulación debe reverificarse con `consultarEstadoFactura()` (estado 3 = Anulado) antes de darla por buena |
| 6 | Credenciales en el código o en logs | Filtración de llaves de integración | Todas las credenciales viven solo en `process.env`, validadas con zod al arrancar (`config/env.ts`) y nunca se envían al frontend; el logger (`lib/logger.ts`) redacta `authorization`, `token*`, `tcCredencial`, `documentId`, `numeroDocumento` y `email` |
| 7 | Reintentos duplicados de PagoFácil (mismo callback dos veces) | Doble factura / doble confirmación | `WebhookEvent.payloadHash` es único; `Payment.pagofacilTransactionId` es único; la transición de estado usa `updateMany({ where: { status: 'PENDING' } })` y revisa `count`, así que dos llamadas concurrentes nunca procesan la orden dos veces (test: `webhook-idempotency.test.ts`) |
| 8 | Token de PagoFácil vencido | Llamadas fallando en producción por token expirado | `integrations/pagofacil/client.ts` cachea el `accessToken` y lo renueva 1 minuto antes de expirar |
| 9 | El servicio `/api/v1/transactions/query` que PagoFácil exige exponer queda abierto a internet | Cualquiera podría consultar el estado de cualquier orden | Protegido con bearer token de 24h emitido por `/auth/token`, rate limit (30 req/min) y responde 409 si `transactionId` y `externalTransactionId` no corresponden a la misma transacción |
| 10 | Cabeceras / CORS | Exposición a XSS, clickjacking, CSRF desde otros orígenes | `@fastify/helmet` activo; CORS restringido a `WEB_ORIGIN` únicamente |
| 11 | Tarjeta | No aplica: el pago es solo por QR. Si se agregara pago con tarjeta, el número debe ofuscarse (primeros y últimos 4 dígitos, resto en cero), como pide el propio manual de FacturaTech |

## Hallazgo adicional sobre el sandbox de FacturaTech (no es nuestro, es de ellos)

Al mandar un método HTTP incorrecto (`GET` en vez de `POST`) a `/api/login`, el
servidor de FacturaTech devuelve un **stack trace completo de Laravel con rutas
internas del servidor** (`/var/www/PHPAPIFacturaTech/vendor/...`). Esto indica que
el modo debug está activo en su ambiente de pruebas, lo que expone información
interna a cualquier request mal formado. Se recomienda reportarlo a FacturaTech.

## Recomendaciones para PagoFácil / FacturaTech (no implementables de nuestro lado)
- Firmar el callback de PagoFácil con HMAC usando un secreto compartido.
- Separar claramente las URLs/credenciales de pruebas y producción.
- Cambiar el formato de emisión de FacturaTech (`ß`/`þ`/`¦`) a JSON estándar.
- Corregir la respuesta de `anularfactura` para que `error` refleje el resultado real.
- Desactivar el modo debug en el sandbox de FacturaTech.

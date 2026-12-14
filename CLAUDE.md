# CLAUDE.md: Tienda demo + PagoFácil QR + FacturaTech

## Contexto
Prueba técnica para PagoFácil Bolivia. Autor: Santos Alarcón (senior full-stack).
Explica cada decisión no obvia en 1-2 líneas cuando generes algo nuevo. No agregues
dependencias sin decir por qué.

## Stack
- Backend: Node 20, Fastify 4, TypeScript estricto, Prisma, PostgreSQL 16, zod para el .env.
- Frontend: React + Vite + Tailwind (carpeta /web).
- Tests: Vitest. Infraestructura: docker-compose.

## APIs externas (ver /docs para los PDF originales)
- PagoFácil: base `https://masterqr.pagofacil.com.bo/api/services/v2`.
  El login manda `tcTokenService`/`tcTokenSecret` como **headers HTTP**, no como body
  (confirmado probando contra el sandbox real: enviarlos en el body da
  "Missing or invalid required headers"). El sandbox además tiene whitelist de IP.
- FacturaTech: base `https://apirest.facturatech.com.bo`. Formato de emisión con
  separadores ß (campo) y þ (fin de registro); el detalle usa ¦ para
  `CodigoProducto¦ActividadEconomica¦CodigoProductoSiat`.

## Estructura
/api/src
  config/env.ts            -> valida el .env con zod; si falta algo, la app no arranca
  modules/products|orders|payments|invoices|webhooks|auth|transactions
  integrations/pagofacil/  -> client.ts (login con token en caché, generateQr, queryTransaction)
  integrations/facturatech/-> client.ts, serializer.ts (ß/þ/¦), sanitize.ts
  lib/logger.ts            -> pino con redact
/api/prisma/schema.prisma
/web
/docs (README.md, SECURITY.md, PDFs originales)

## Reglas obligatorias
1. Nunca confiar en el callback de PagoFácil: siempre confirmar con /query-transaction
   y validar monto, moneda y orden.
2. Los montos se calculan en el backend desde la BD. Usar Decimal, nunca float para dinero.
3. Cambios de estado atómicos: updateMany con where { id, status: 'PENDING' } y revisar count.
   PENDING -> PAID -> INVOICED (o INVOICE_ERROR). Nunca facturar dos veces la misma orden.
4. Cada campo que va a FacturaTech pasa por sanitizeField(): quitar ß, þ, ¦, \r y \n
   y recortar los espacios. Tiene que tener tests.
5. Formato FacturaTech: campos separados por ß, fila terminada en þ, detalle con
   CodigoProducto¦ActividadEconomica¦CodigoProductoSiat. Decimales con coma (como en el
   ejemplo del documento).
6. FacturaTech: no fiarse solo de "error" (el propio manual muestra "error":0 incluso en su
   ejemplo de "Caso de Error" al anular); en anular, verificar con consultarestadofactura.
7. Las credenciales solo existen en process.env. Nunca se loguean ni se envían al front.
   Logger con redact de: authorization, token*, tcCredencial, documentId, numeroDocumento, email.
8. FACTURATECH_ENV y PAGOFACIL_ENV son obligatorios. Si están en "prod", la app no arranca.
9. Validar con JSON Schema todas las rutas. Errores con formato { code, message } y
   códigos 400/401/403/404/409/422.
10. Endpoints públicos con rate limit; helmet activo; CORS solo para WEB_ORIGIN.
11. Commits pequeños, con mensajes en inglés y en imperativo.

## Tests mínimos
- sanitizeField: elimina separadores y saltos de línea.
- serializer: arma tcFactura y tcFacturaDetalle igual que el ejemplo del documento.
- webhook: un callback falso (query-transaction != pagado) NO cambia la orden.
- webhook: dos callbacks iguales generan una sola factura.
- orders: el total se calcula en el servidor e ignora un "amount" enviado por el cliente.

## Comandos
docker compose up -d   |  npm run dev  |  npx prisma migrate dev  |  npm test

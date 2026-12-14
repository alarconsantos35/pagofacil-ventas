# Tienda demo - Pago QR PagoFácil + Factura FacturaTech

Tienda simple (catálogo, carrito, checkout) con pago por QR vía PagoFácil y emisión
automática de factura electrónica vía FacturaTech al confirmarse el pago.

## Stack
- API: Node 20, Fastify, TypeScript, Prisma, PostgreSQL.
- Web: React + Vite + Tailwind.
- Tests: Vitest.

## Cómo levantarlo

1. Copiar `.env.example` a `.env` y completar credenciales.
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
5. Túnel público para el callback de PagoFácil (su sandbox llama a tu `callbackUrl`
   desde internet):
   ```
   cloudflared tunnel --url http://localhost:3000
   ```
   Poner esa URL en `PUBLIC_BASE_URL` del `.env` y reiniciar la API.

## Tests
```
cd api && npm test
```

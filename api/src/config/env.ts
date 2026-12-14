import { z } from "zod";

const nonProd = z.string().refine((v) => v !== "prod", {
  message: "este proyecto es una prueba: PAGOFACIL_ENV/FACTURATECH_ENV no pueden ser 'prod'",
});

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  WEB_ORIGIN: z.string().url(),
  PUBLIC_BASE_URL: z.string().optional().default(""),

  PAGOFACIL_ENV: nonProd,
  PAGOFACIL_BASE_URL: z.string().url(),
  PAGOFACIL_TOKEN_SERVICE: z.string().min(1),
  PAGOFACIL_TOKEN_SECRET: z.string().min(1),
  PAGOFACIL_PAYMENT_METHOD_ID: z.string().min(1),

  FACTURATECH_ENV: nonProd,
  FACTURATECH_BASE_URL: z.string().url(),
  FACTURATECH_TOKEN_SERVICE: z.string().min(1),
  FACTURATECH_TOKEN_SECRET: z.string().min(1),
  FACTURATECH_CREDENCIAL: z.string().min(1),
  // Distinto de FACTURATECH_CREDENCIAL ("codigo de sistema"): este es el valor que
  // va en tcEmpresa/tcPuntoVenta en emitirfacturaonline. Usar el codigo de sistema
  // ahi en vez de este valor es lo que causaba el error "Codigo Asociacion".
  FACTURATECH_CREDENCIAL_ASOCIACION: z.string().min(1),
  FACTURATECH_NIT: z.string().min(1),
  FACTURATECH_RAZON_SOCIAL: z.string().min(1),
  FACTURATECH_DIRECCION: z.string().min(1),
  FACTURATECH_LOCALIDAD: z.string().min(1),
  FACTURATECH_TELEFONOS: z.string().min(1),
  FACTURATECH_CODIGO_SUCURSAL: z.coerce.number().int(),
  FACTURATECH_CODIGO_PUNTO_VENTA: z.coerce.number().int(),
  FACTURATECH_NOMBRE_SUCURSAL: z.string().min(1),
  FACTURATECH_NOMBRE_PUNTO_VENTA: z.string().min(1),
  FACTURATECH_DOC_SECTOR: z.coerce.number().int(),
  // El Product de este demo no tiene actividad economica / codigo SIAT por fila
  // (es una tienda de prueba de un solo rubro). Se usa un codigo del Anexo A
  // confirmado real contra el sandbox para TODO el catalogo. TODO: si el catalogo
  // real tuviera varios rubros, esto deberia ser una columna de Product, no un
  // default global.
  FACTURATECH_DEFAULT_ACTIVIDAD_ECONOMICA: z.string().min(1),
  FACTURATECH_DEFAULT_CODIGO_PRODUCTO_SIAT: z.string().min(1),

  INTERNAL_API_SECRET: z.string().min(16),
});

// Falla rápido al arrancar: preferible a un 500 silencioso en producción de prueba.
const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Config invalida (.env):", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import {
  buildTcEmpresa,
  buildTcEmpresaMultisector,
  buildTcFactura,
  buildTcFacturaDetalle,
  buildTcPuntoVenta,
  type FacturaDetalleItem,
  type FacturaInput,
} from "./serializer.js";

interface TokenCache {
  token: string;
  // FacturaTech no documenta expiración explícita del login; re-autenticamos cada
  // llamada si no hay cache o si un 401 nos obliga (ver renovación abajo).
  fetchedAt: number;
}

let cache: TokenCache | null = null;
const TOKEN_TTL_MS = 25 * 60_000; // margen conservador: 25 min

async function login(): Promise<string> {
  const res = await fetch(`${env.FACTURATECH_BASE_URL}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      TokenService: env.FACTURATECH_TOKEN_SERVICE,
      TokenSecret: env.FACTURATECH_TOKEN_SECRET,
    }),
  });
  const json = (await res.json()) as { error: number; message: string; values: string };
  if (json.error !== 0) {
    logger.error({ message: json.message }, "facturatech_login_error");
    throw new Error(`FacturaTech login: ${json.message}`);
  }
  cache = { token: json.values, fetchedAt: Date.now() };
  return cache.token;
}

async function getToken(): Promise<string> {
  if (cache && Date.now() - cache.fetchedAt < TOKEN_TTL_MS) return cache.token;
  return login();
}

async function call<T>(path: string, body: unknown, retry = true): Promise<T> {
  const token = await getToken();
  const res = await fetch(`${env.FACTURATECH_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      // Confirmado contra el sandbox real: el header debe ser "Authorization"
      // (el PDF lo escribe en minusculas como "authorizacion", pero eso da
      // "Error Token: The token could not be parsed from the request").
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  if (res.status === 401 && retry) {
    cache = null;
    return call<T>(path, body, false);
  }
  const json = (await res.json()) as { error: number; message: string; values: T };
  if (json.error !== 0) {
    logger.error({ path, message: json.message }, "facturatech_error");
    throw new Error(`FacturaTech ${path}: ${json.message}`);
  }
  return json.values;
}

export interface EmitirFacturaInput {
  factura: FacturaInput;
  detalle: FacturaDetalleItem[];
}

export interface EmitirFacturaResult {
  CUF: string;
  FacturaXML: string;
  FacturaPDF: string;
  Transaccion: boolean;
  Estado: boolean;
  TipoEmision: number;
  FacturaNube: number;
}

export async function emitirFacturaOnline(input: EmitirFacturaInput): Promise<EmitirFacturaResult> {
  return call<EmitirFacturaResult>("/api/servicio/emitirfacturaonline", {
    tcEmpresa: buildTcEmpresa({
      credencial: env.FACTURATECH_CREDENCIAL_ASOCIACION,
      nit: env.FACTURATECH_NIT,
      razonSocial: env.FACTURATECH_RAZON_SOCIAL,
      direccion: env.FACTURATECH_DIRECCION,
      localidad: env.FACTURATECH_LOCALIDAD,
      telefonos: env.FACTURATECH_TELEFONOS,
    }),
    tcPuntoVenta: buildTcPuntoVenta({
      codigoSucursal: env.FACTURATECH_CODIGO_SUCURSAL,
      codigoPuntoVenta: env.FACTURATECH_CODIGO_PUNTO_VENTA,
      nombreSucursal: env.FACTURATECH_NOMBRE_SUCURSAL,
      nombrePuntoVenta: env.FACTURATECH_NOMBRE_PUNTO_VENTA,
      direccion: env.FACTURATECH_DIRECCION,
      telefonos: env.FACTURATECH_TELEFONOS,
    }),
    tcFactura: buildTcFactura(input.factura),
    tcFacturaDetalle: buildTcFacturaDetalle(input.detalle),
  });
}

export interface EmitirFacturaMultisectorInput {
  nit: string;
  tipoDocumentoSector: number;
  codigoProductoSiat: string;
  factura: FacturaInput;
  detalle: FacturaDetalleItem[];
}

// Version multisector de emitirFacturaOnline: unico camino confirmado contra el
// sandbox real (2026-12-21) que SIAT acepta para el sector 35 (Compra Venta
// Bonificaciones). La version "general" (emitirfacturaonline) no sirve para este
// sector: su tcEmpresa de 6 campos no tiene donde mandar TipoDocumentoSector.
export async function emitirFacturaOnlineMultisector(
  input: EmitirFacturaMultisectorInput,
): Promise<EmitirFacturaResult> {
  return call<EmitirFacturaResult>("/api/servicio/emitirfacturaonlinemultisector", {
    tcEmpresa: buildTcEmpresaMultisector({
      credencial: env.FACTURATECH_CREDENCIAL_ASOCIACION,
      nit: input.nit,
      tipoDocumentoSector: input.tipoDocumentoSector,
      codigoProductoSiat: input.codigoProductoSiat,
    }),
    tcPuntoVenta: buildTcPuntoVenta({
      codigoSucursal: env.FACTURATECH_CODIGO_SUCURSAL,
      codigoPuntoVenta: env.FACTURATECH_CODIGO_PUNTO_VENTA,
      nombreSucursal: env.FACTURATECH_NOMBRE_SUCURSAL,
      nombrePuntoVenta: env.FACTURATECH_NOMBRE_PUNTO_VENTA,
      direccion: env.FACTURATECH_DIRECCION,
      telefonos: env.FACTURATECH_TELEFONOS,
    }),
    tcFactura: buildTcFactura(input.factura),
    tcFacturaDetalle: buildTcFacturaDetalle(input.detalle),
    tcFacturaSector: "",
    tcFacturaDetalleSector: "",
    tnTipoEmision: 1,
  });
}

// IMPORTANTE (hallazgo de seguridad): FacturaTech documenta que "anularfactura"
// puede devolver error:0 incluso cuando la anulación falló (así lo muestra su
// propio manual en el ejemplo de "Caso de Error"). Nunca confiar en error/values;
// siempre reconfirmar con consultarEstadoFactura (estado 3 = Anulado).
export async function anularFactura(cuf: string): Promise<void> {
  await call("/api/servicio/anularfactura", {
    tcCUF: cuf,
    tcCredencial: env.FACTURATECH_CREDENCIAL,
  });
}

export interface ConsultarEstadoFacturaResult {
  EstadoFacturaTech: { Estado: number; Descripcion: string };
  EstadoSiat: { Estado: number; Descripcion: string };
}

export async function consultarEstadoFactura(args: {
  cuf: string;
  numeroFactura: number;
  codigoSucursal: number;
  codigoPuntoVenta: number;
}): Promise<ConsultarEstadoFacturaResult> {
  return call<ConsultarEstadoFacturaResult>("/api/servicio/consultarestadofactura", {
    tcCredencial: env.FACTURATECH_CREDENCIAL,
    tcCUF: args.cuf,
    tnNumeroFactura: args.numeroFactura,
    tnCodigoSucursal: args.codigoSucursal,
    tnCodigoPuntoVenta: args.codigoPuntoVenta,
  });
}

export interface ObtenerFacturaDigitalResult {
  CUF: string;
  FacturaXML: string;
  FacturaPDF: string;
  Transaccion: boolean;
}

export async function obtenerFacturaDigital(cuf: string): Promise<ObtenerFacturaDigitalResult> {
  return call<ObtenerFacturaDigitalResult>("/api/servicio/obtenerfacturadigital", { tcCUF: cuf });
}

// Tabla 4.2 del manual.
export const SIAT_ESTADO = {
  PENDIENTE: 1,
  VALIDO: 2,
  ANULADO: 3,
  OBSERVADO: 4,
  RECHAZADO: 5,
} as const;

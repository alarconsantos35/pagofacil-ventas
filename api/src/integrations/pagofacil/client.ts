import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";

interface TokenCache {
  accessToken: string;
  expiresAt: number;
}

let cache: TokenCache | null = null;

export interface OrderDetailItem {
  serial: number;
  product: string;
  quantity: number;
  price: number;
  discount: number;
  total: number;
}

export interface GenerateQrInput {
  clientName: string;
  documentType: number;
  documentId: string;
  phoneNumber: string;
  email: string;
  paymentNumber: string;
  amount: number;
  currency: number;
  clientCode: string;
  callbackUrl: string;
  orderDetail: OrderDetailItem[];
}

export interface GenerateQrResult {
  // Confirmado contra el sandbox real: PagoFacil devuelve transactionId como numero,
  // no como string (el PDF no lo deja claro).
  transactionId: number;
  paymentMethodTransactionId: string;
  status: number;
  expirationDate: string;
  qrBase64: string;
  checkoutUrl?: string;
  deepLink?: string;
  qrContentUrl?: string;
  universalUrl?: string;
}

export interface QueryTransactionResult {
  pagofacilTransactionId: string;
  companyTransactionId: string;
  paymentMethodId: number;
  paymentStatus: number;
  amount: string;
  currencyId: number;
  paymentDate: string;
  paymentTime: string;
}

async function request<T>(path: string, token: string | null, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${env.PAGOFACIL_BASE_URL}${path}`, {
    method: "POST",
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json()) as { error: number; status: number; message: string; values: T };
  if (json.error !== 0) {
    logger.error({ path, status: json.status, message: json.message }, "pagofacil_error");
    throw new Error(`PagoFacil: ${json.message}`);
  }
  return json.values;
}

// El PDF documenta tcTokenService/tcTokenSecret como body JSON, pero el sandbox real
// solo los acepta como headers HTTP (confirmado contra el endpoint real: el body da
// "Missing or invalid required headers").
async function login(): Promise<string> {
  const res = await fetch(`${env.PAGOFACIL_BASE_URL}/login`, {
    method: "POST",
    headers: {
      tcTokenService: env.PAGOFACIL_TOKEN_SERVICE,
      tcTokenSecret: env.PAGOFACIL_TOKEN_SECRET,
    },
  });
  const json = (await res.json()) as {
    error: number;
    message: string;
    values: { accessToken: string; expiresInMinutes: number };
  };
  if (json.error !== 0) {
    logger.error({ message: json.message }, "pagofacil_login_error");
    throw new Error(`PagoFacil login: ${json.message}`);
  }
  // Renovamos 1 minuto antes de que expire para no quedar nunca sin token.
  cache = {
    accessToken: json.values.accessToken,
    expiresAt: Date.now() + (json.values.expiresInMinutes - 1) * 60_000,
  };
  return cache.accessToken;
}

async function getToken(): Promise<string> {
  if (cache && cache.expiresAt > Date.now()) return cache.accessToken;
  return login();
}

export async function generateQr(input: GenerateQrInput): Promise<GenerateQrResult> {
  const token = await getToken();
  return request<GenerateQrResult>(
    "/generate-qr",
    token,
    {
      paymentMethod: Number(env.PAGOFACIL_PAYMENT_METHOD_ID),
      ...input,
    },
  );
}

export async function queryTransaction(
  companyTransactionId: string,
): Promise<QueryTransactionResult> {
  const token = await getToken();
  return request<QueryTransactionResult>("/query-transaction", token, { companyTransactionId });
}

export async function listEnabledServices(): Promise<
  Array<{
    paymentMethodId: number;
    paymentMethodName: string;
    currencyName: string;
    maxAmountPerDay: number;
    maxAmountPerTransaction: number;
  }>
> {
  const token = await getToken();
  return request("/list-enabled-services", token);
}

// Contra el sandbox real solo se pudo confirmar paymentStatus=1 => "En Proceso"
// (pendiente de pago). El sandbox no tiene endpoint para simular un pago, y
// /bibliography/status tampoco documenta el enum completo, asi que el valor de
// "pagado" sigue sin confirmar. TODO: preguntar a la empresa el codigo numerico
// exacto de "pagado" (y de "rechazado"/"expirado" si existen) antes de confiar en
// este valor para marcar una orden como PAID.
export const PAGOFACIL_PAID_STATUS = 2;

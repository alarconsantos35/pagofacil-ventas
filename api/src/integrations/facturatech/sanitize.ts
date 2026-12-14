// ß, þ y ¦ son los separadores del formato de FacturaTech (ver doc, Anexo 4.1.1).
// Un valor de usuario que contenga alguno rompe el parseo del lado de FacturaTech
// o, peor, permite inyectar campos/filas falsos ("inyección" del hallazgo de seguridad).
const FORBIDDEN = /[ßþ¦\r\n]/g;

export function sanitizeField(value: string | number): string {
  return String(value).replace(FORBIDDEN, "").trim();
}

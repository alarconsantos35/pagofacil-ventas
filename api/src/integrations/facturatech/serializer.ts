import { sanitizeField } from "./sanitize.js";

const FIELD_SEP = "ß"; // ß
const ROW_END = "þ"; // þ
const DETAIL_SEP = "¦"; // ¦

function row(fields: Array<string | number>): string {
  return fields.map(sanitizeField).join(FIELD_SEP) + ROW_END;
}

// El PDF documenta decimales con coma ("91,00"), pero contra el sandbox real eso
// rompe emitirfacturaonline con "Error de sintaxis AL insertar Factura" (error de
// insercion en su propio backend). Con punto el request pasa esa etapa y llega a
// la validacion real de SIAT. El punto es lo que de verdad funciona, pese a lo
// que dice el documento.
function decimalCsv(n: number): string {
  return n.toFixed(2);
}

export interface EmpresaInput {
  credencial: string;
  nit: string;
  razonSocial: string;
  direccion: string;
  localidad: string;
  telefonos: string;
}

export function buildTcEmpresa(i: EmpresaInput): string {
  return row([i.credencial, i.nit, i.razonSocial, i.direccion, i.localidad, i.telefonos]);
}

export interface EmpresaMultisectorInput {
  credencial: string;
  nit: string;
  tipoDocumentoSector: number;
  codigoProductoSiat: string;
}

// ActividadEconomica se manda siempre vacia: confirmado contra el sandbox real
// (2026-12-21) que mandar un valor ahi produce el rechazo SIAT 1017 "producto 6"
// sin importar el codigo de producto enviado; vacia, SIAT valida bien.
export function buildTcEmpresaMultisector(i: EmpresaMultisectorInput): string {
  return row([i.credencial, i.nit, "", i.tipoDocumentoSector, i.codigoProductoSiat]);
}

export interface PuntoVentaInput {
  codigoSucursal: number;
  codigoPuntoVenta: number;
  nombreSucursal: string;
  nombrePuntoVenta: string;
  direccion: string;
  telefonos: string;
}

export function buildTcPuntoVenta(i: PuntoVentaInput): string {
  return row([
    i.codigoSucursal,
    i.codigoPuntoVenta,
    i.nombreSucursal,
    i.nombrePuntoVenta,
    i.direccion,
    i.telefonos,
  ]);
}

export interface FacturaInput {
  nitEmisor: string;
  razonSocialEmisor: string;
  municipio: string;
  telefono: string;
  numeroFactura: number;
  codigoSucursal: number;
  direccion: string;
  codigoPuntoVenta: number;
  fechaEmision: string; // yyyy-MM-dd
  horaEmision: string; // HH:mm:ss.fff
  nombreRazonSocial: string;
  codigoTipoDocumentoIdentidad: number;
  numeroDocumento: string;
  complemento: string;
  codigoCliente: string;
  codigoMetodoPago: number;
  numeroTarjeta: string;
  montoTotal: number;
  montoTotalSujetoIva: number;
  codigoMoneda: number;
  tipoCambio: number;
  montoGiftCard: number;
  descuentoAdicional: number;
  codigoExcepcion: number;
  usuario: string;
  sector: number;
  correoCliente: string;
}

export function buildTcFactura(i: FacturaInput): string {
  return row([
    i.nitEmisor,
    i.razonSocialEmisor,
    i.municipio,
    i.telefono,
    i.numeroFactura,
    i.codigoSucursal,
    i.direccion,
    i.codigoPuntoVenta,
    i.fechaEmision,
    i.horaEmision,
    i.nombreRazonSocial,
    i.codigoTipoDocumentoIdentidad,
    i.numeroDocumento,
    i.complemento,
    i.codigoCliente,
    i.codigoMetodoPago,
    i.numeroTarjeta,
    decimalCsv(i.montoTotal),
    decimalCsv(i.montoTotalSujetoIva),
    i.codigoMoneda,
    i.tipoCambio,
    decimalCsv(i.montoGiftCard),
    decimalCsv(i.descuentoAdicional),
    i.codigoExcepcion,
    i.usuario,
    i.sector,
    i.correoCliente,
  ]);
}

export interface FacturaDetalleItem {
  codigoProducto: string;
  actividadEconomica: string;
  codigoProductoSiat: string;
  descripcion: string;
  cantidad: number;
  unidadMedida: number;
  precioUnitario: number;
  montoDescuento: number;
  subTotal: number;
  numeroSerie: string;
  numeroImei: string;
}

export function buildTcFacturaDetalle(items: FacturaDetalleItem[]): string {
  return items
    .map((it) => {
      // Los 3 subcampos del primer campo van unidos por ¦, no por ß.
      const compound = [it.codigoProducto, it.actividadEconomica, it.codigoProductoSiat]
        .map(sanitizeField)
        .join(DETAIL_SEP);
      return (
        [
          compound,
          sanitizeField(it.descripcion),
          sanitizeField(it.cantidad),
          sanitizeField(it.unidadMedida),
          decimalCsv(it.precioUnitario),
          decimalCsv(it.montoDescuento),
          decimalCsv(it.subTotal),
          sanitizeField(it.numeroSerie),
          sanitizeField(it.numeroImei),
        ].join(FIELD_SEP) + ROW_END
      );
    })
    .join("");
}

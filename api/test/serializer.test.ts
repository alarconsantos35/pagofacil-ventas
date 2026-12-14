import { describe, expect, it } from "vitest";
import { buildTcEmpresa, buildTcFacturaDetalle } from "../src/integrations/facturatech/serializer.js";

describe("buildTcEmpresa", () => {
  it("arma la fila igual que el ejemplo del manual (campos ß, fin þ)", () => {
    const out = buildTcEmpresa({
      credencial: "42d784bbb0d070fdf6a10958ea07af53edfe716f3c42477ac0ee22d14a735d2d",
      nit: "3879294013",
      razonSocial: "EmpresaDEMO",
      direccion: "Av Alemana Nro 345",
      localidad: "Santa Cruz de la Sierra",
      telefonos: "33584828",
    });
    expect(out).toBe(
      "42d784bbb0d070fdf6a10958ea07af53edfe716f3c42477ac0ee22d14a735d2dß3879294013ßEmpresaDEMOßAv Alemana Nro 345ßSanta Cruz de la Sierraß33584828þ",
    );
  });
});

describe("buildTcFacturaDetalle", () => {
  it("junta codigoProducto, actividad y codigoProductoSiat con ¦", () => {
    const out = buildTcFacturaDetalle([
      {
        codigoProducto: "ABC123",
        actividadEconomica: "10000",
        codigoProductoSiat: "5555",
        descripcion: "Item",
        cantidad: 3,
        unidadMedida: 47,
        precioUnitario: 27,
        montoDescuento: 0,
        subTotal: 81,
        numeroSerie: "",
        numeroImei: "",
      },
    ]);
    expect(out).toBe("ABC123¦10000¦5555ßItemß3ß47ß27.00ß0.00ß81.00ßßþ");
  });

  it("concatena varios items, cada uno terminado en þ", () => {
    const base = {
      codigoProducto: "A",
      actividadEconomica: "1",
      codigoProductoSiat: "2",
      descripcion: "x",
      cantidad: 1,
      unidadMedida: 57,
      precioUnitario: 1,
      montoDescuento: 0,
      subTotal: 1,
      numeroSerie: "",
      numeroImei: "",
    };
    const out = buildTcFacturaDetalle([base, base]);
    expect(out.split("þ").filter(Boolean)).toHaveLength(2);
  });
});

import { describe, expect, it } from "vitest";
import { sanitizeField } from "../src/integrations/facturatech/sanitize.js";

describe("sanitizeField", () => {
  it("elimina los separadores ß, þ y ¦", () => {
    expect(sanitizeField("Pedßro þMal¦o")).toBe("Pedro Malo");
  });

  it("elimina saltos de linea", () => {
    expect(sanitizeField("linea1\r\nlinea2")).toBe("linea1linea2");
  });

  it("recorta espacios al inicio/fin", () => {
    expect(sanitizeField("  hola  ")).toBe("hola");
  });

  it("convierte numeros a string", () => {
    expect(sanitizeField(42)).toBe("42");
  });
});

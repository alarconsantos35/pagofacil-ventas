import { describe, expect, it } from "vitest";
import { priceOrderItems } from "../src/modules/orders/pricing.js";

describe("priceOrderItems", () => {
  it("calcula el total desde el precio de la BD, no desde el cliente", () => {
    const products = [{ id: "p1", price: 10 }, { id: "p2", price: 5 }];
    const { totalAmount, items } = priceOrderItems(
      [
        { productId: "p1", quantity: 2 },
        { productId: "p2", quantity: 3 },
      ],
      products,
    );
    // Si un atacante mandara { amount: 0.01 }, esta funcion ni lo recibe: no hay forma
    // de que el total salga de otro lado que no sea el precio de la BD.
    expect(totalAmount).toBe(10 * 2 + 5 * 3);
    expect(items[0].subtotal).toBe(20);
    expect(items[1].subtotal).toBe(15);
  });

  it("lanza si un producto no esta en la lista de precios validos", () => {
    expect(() => priceOrderItems([{ productId: "ghost", quantity: 1 }], [])).toThrow();
  });
});

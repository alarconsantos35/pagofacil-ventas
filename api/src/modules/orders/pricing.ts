export interface PricedProduct {
  id: string;
  price: number;
}

export interface OrderItemInput {
  productId: string;
  quantity: number;
}

export interface PricedItem {
  productId: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

// El monto SIEMPRE sale de esta funcion, usando el precio que esta en la BD
// (parametro `products`). Un "amount" que venga del cliente se ignora por diseno:
// esta funcion ni siquiera lo recibe como parametro.
export function priceOrderItems(
  items: OrderItemInput[],
  products: PricedProduct[],
): { items: PricedItem[]; totalAmount: number } {
  const priced = items.map((i) => {
    const product = products.find((p) => p.id === i.productId);
    if (!product) throw new Error(`Producto no encontrado: ${i.productId}`);
    const unitPrice = product.price;
    return { productId: i.productId, quantity: i.quantity, unitPrice, subtotal: unitPrice * i.quantity };
  });
  const totalAmount = priced.reduce((sum, it) => sum + it.subtotal, 0);
  return { items: priced, totalAmount };
}

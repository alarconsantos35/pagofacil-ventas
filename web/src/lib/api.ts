const BASE = "/api";

export interface Product {
  id: string;
  sku: string;
  name: string;
  price: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    // Solo mandamos Content-Type cuando hay body: Fastify rechaza un POST sin
    // body si el header dice application/json ("Body cannot be empty...").
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? `Error ${res.status}`);
  }
  return res.json();
}

export const api = {
  getProducts: () => request<Product[]>("/products"),
  createOrder: (body: unknown) => request("/orders", { method: "POST", body: JSON.stringify(body) }),
  payOrder: (orderId: string) => request(`/orders/${orderId}/pay`, { method: "POST" }),
  orderStatus: (orderId: string) => request<{ id: string; status: string }>(`/orders/${orderId}/status`),
};

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useCart } from "../lib/cart";

export function Cart() {
  const { items, remove, total, clear } = useCart();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    customerName: "",
    docType: 1,
    docNumber: "",
    email: "",
    phoneNumber: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function checkout() {
    setError(null);
    setLoading(true);
    try {
      const order = await api.createOrder({
        ...form,
        items: items.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
      });
      clear();
      navigate(`/checkout/${(order as { id: string }).id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto p-6">
      <Link to="/" className="text-blue-600 underline">
        ← Volver al catálogo
      </Link>
      <h1 className="text-2xl font-semibold my-4">Carrito</h1>

      <ul className="divide-y mb-4">
        {items.map((i) => (
          <li key={i.product.id} className="py-2 flex justify-between items-center">
            <span>
              {i.product.name} x{i.quantity}
            </span>
            <div className="flex items-center gap-3">
              <span>Bs {(i.product.price * i.quantity).toFixed(2)}</span>
              <button onClick={() => remove(i.product.id)} className="text-red-600 text-sm">
                Quitar
              </button>
            </div>
          </li>
        ))}
      </ul>

      <p className="font-semibold mb-4">Total: Bs {total.toFixed(2)}</p>

      <div className="grid gap-2 mb-4">
        <input
          placeholder="Nombre completo"
          className="border rounded px-3 py-2"
          value={form.customerName}
          onChange={(e) => setForm({ ...form, customerName: e.target.value })}
        />
        <input
          placeholder="Nro. de documento (CI)"
          className="border rounded px-3 py-2"
          value={form.docNumber}
          onChange={(e) => setForm({ ...form, docNumber: e.target.value })}
        />
        <input
          placeholder="Email"
          type="email"
          className="border rounded px-3 py-2"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
        <input
          placeholder="Nro. de celular"
          className="border rounded px-3 py-2"
          value={form.phoneNumber}
          onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
        />
      </div>

      {error && <p className="text-red-600 mb-2">{error}</p>}

      <button
        disabled={items.length === 0 || loading}
        onClick={checkout}
        className="bg-blue-600 text-white rounded px-4 py-2 disabled:opacity-50"
      >
        {loading ? "Creando orden..." : "Ir a pagar"}
      </button>
    </div>
  );
}

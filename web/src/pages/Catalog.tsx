import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Product } from "../lib/api";
import { useCart } from "../lib/cart";

export function Catalog() {
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { add, items } = useCart();

  useEffect(() => {
    api.getProducts().then(setProducts).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="max-w-3xl mx-auto p-6">
      <header className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-semibold">Catálogo</h1>
        <Link to="/cart" className="text-blue-600 underline">
          Carrito ({items.length})
        </Link>
      </header>

      {error && <p className="text-red-600">{error}</p>}

      <ul className="grid gap-4 sm:grid-cols-2">
        {products.map((p) => (
          <li key={p.id} className="border rounded-lg p-4 flex flex-col gap-2">
            <span className="font-medium">{p.name}</span>
            <span className="text-gray-600">Bs {p.price.toFixed(2)}</span>
            <button
              onClick={() => add(p)}
              className="mt-2 bg-blue-600 text-white rounded px-3 py-1 hover:bg-blue-700"
            >
              Agregar al carrito
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

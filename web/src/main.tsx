import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import "./index.css";
import { CartProvider } from "./lib/cart";
import { Catalog } from "./pages/Catalog";
import { Cart } from "./pages/Cart";
import { Checkout } from "./pages/Checkout";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <CartProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Catalog />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout/:orderId" element={<Checkout />} />
        </Routes>
      </BrowserRouter>
    </CartProvider>
  </React.StrictMode>,
);

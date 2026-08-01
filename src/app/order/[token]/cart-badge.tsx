"use client";

import { useCart } from "./cart-context";

export function CartBadge() {
  const { items } = useCart();
  const count = items.reduce((sum, i) => sum + i.quantity, 0);

  return <span>Cart{count > 0 ? ` (${count})` : ""}</span>;
}

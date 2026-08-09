"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { BRAND_NAME } from "@/lib/brand";

export type CartItem = {
  key: string;
  type: "package" | "catalogue_item";
  id: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  containsAlcohol?: boolean;
};

type CartContextValue = {
  items: CartItem[];
  add: (item: Omit<CartItem, "quantity" | "key">, quantity?: number) => void;
  updateQuantity: (key: string, quantity: number) => void;
  remove: (key: string) => void;
  subtotalCents: number;
  // Host Responsibility Policy §3, Declaration One: affirmed once per
  // cart, on first adding an alcohol item, not re-shown per item after.
  // Persisted here (not the server) because no order exists yet at
  // add-to-cart time — Milestone 4's checkout is what will eventually
  // read this and write it to orders.alcohol_declaration_1_at.
  alcoholAgeDeclaredAt: string | null;
  declareAlcoholAge: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

type StoredCart = {
  items: CartItem[];
  alcoholAgeDeclaredAt: string | null;
};

export function CartProvider({
  token,
  children,
}: {
  token: string;
  children: React.ReactNode;
}) {
  const storageKey = `${BRAND_NAME.toLowerCase()}-cart-${token}`;
  const [items, setItems] = useState<CartItem[]>([]);
  const [alcoholAgeDeclaredAt, setAlcoholAgeDeclaredAt] = useState<
    string | null
  >(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        // Older carts stored a bare array — fall back cleanly instead of
        // treating that shape as corrupt.
        if (Array.isArray(parsed)) {
          setItems(parsed);
        } else {
          const stored = parsed as StoredCart;
          setItems(stored.items ?? []);
          setAlcoholAgeDeclaredAt(stored.alcoholAgeDeclaredAt ?? null);
        }
      }
    } catch {
      // Corrupt or inaccessible localStorage — start with an empty cart.
    }
    setHydrated(true);
  }, [storageKey]);

  useEffect(() => {
    if (!hydrated) return;
    const stored: StoredCart = { items, alcoholAgeDeclaredAt };
    localStorage.setItem(storageKey, JSON.stringify(stored));
  }, [items, alcoholAgeDeclaredAt, storageKey, hydrated]);

  const add = useCallback(
    (item: Omit<CartItem, "quantity" | "key">, quantity = 1) => {
      const key = `${item.type}:${item.id}`;
      setItems((prev) => {
        const existing = prev.find((i) => i.key === key);
        if (existing) {
          return prev.map((i) =>
            i.key === key ? { ...i, quantity: i.quantity + quantity } : i,
          );
        }
        return [...prev, { ...item, key, quantity }];
      });
    },
    [],
  );

  const updateQuantity = useCallback((key: string, quantity: number) => {
    setItems((prev) => {
      if (quantity <= 0) return prev.filter((i) => i.key !== key);
      return prev.map((i) => (i.key === key ? { ...i, quantity } : i));
    });
  }, []);

  const remove = useCallback((key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key));
  }, []);

  const declareAlcoholAge = useCallback(() => {
    setAlcoholAgeDeclaredAt(new Date().toISOString());
  }, []);

  const subtotalCents = items.reduce(
    (sum, i) => sum + i.unitPriceCents * i.quantity,
    0,
  );

  return (
    <CartContext.Provider
      value={{
        items,
        add,
        updateQuantity,
        remove,
        subtotalCents,
        alcoholAgeDeclaredAt,
        declareAlcoholAge,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}

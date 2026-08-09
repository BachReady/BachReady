"use client";

import Link from "next/link";
import { useCart } from "../cart-context";

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export function CartSummary({ token }: { token: string }) {
  const { items, updateQuantity, remove, subtotalCents } = useCart();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">Your cart</h1>
        <Link href={`/order/${token}`} className="text-sm text-neutral-500">
          &larr; Continue browsing
        </Link>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-neutral-500">Your cart is empty.</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <li
                key={item.key}
                className="flex items-center justify-between gap-3 rounded border border-neutral-200 bg-white p-3"
              >
                <div>
                  <p className="text-sm font-medium">{item.name}</p>
                  <p className="text-xs text-neutral-500">
                    {formatPrice(item.unitPriceCents)} each
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    value={item.quantity}
                    onChange={(e) =>
                      updateQuantity(
                        item.key,
                        parseInt(e.target.value, 10) || 0,
                      )
                    }
                    className="w-16 rounded border border-neutral-300 px-2 py-1 text-sm"
                  />
                  <span className="w-16 text-right text-sm font-medium">
                    {formatPrice(item.unitPriceCents * item.quantity)}
                  </span>
                  <button
                    onClick={() => remove(item.key)}
                    className="text-xs text-neutral-400 hover:text-red-600"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between rounded border border-neutral-200 bg-white p-4">
            <span className="font-medium">Subtotal</span>
            <span className="text-lg font-semibold">
              {formatPrice(subtotalCents)}
            </span>
          </div>

          {/* Host Responsibility Policy §3, Declaration Two: once real
              checkout exists (Milestone 4), an order containing an
              alcohol item must show the Appendix A Declaration Two
              wording here, immediately before payment, and persist its
              timestamp to orders.alcohol_declaration_2_at alongside
              alcohol_declaration_1_at from the cart. Not built now —
              there's no payment step yet to attach it to. */}
          <button
            disabled
            title="Payments are coming in a future update"
            className="w-full cursor-not-allowed rounded bg-neutral-300 px-4 py-3 text-sm font-medium text-neutral-500"
          >
            Continue to payment — coming soon
          </button>
        </>
      )}
    </div>
  );
}

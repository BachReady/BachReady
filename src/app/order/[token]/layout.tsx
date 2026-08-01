import Link from "next/link";
import { notFound } from "next/navigation";
import { getBookingByToken } from "@/lib/guest-booking";
import { CartProvider } from "./cart-context";
import { CartBadge } from "./cart-badge";

type Params = Promise<{ token: string }>;

export default async function GuestOrderLayout({
  params,
  children,
}: {
  params: Params;
  children: React.ReactNode;
}) {
  const { token } = await params;
  const booking = await getBookingByToken(token);

  if (!booking) notFound();

  return (
    <CartProvider token={token}>
      <div className="min-h-screen bg-neutral-50">
        <header className="border-b border-neutral-200 bg-white">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
            <div>
              <p className="text-sm font-semibold">{booking.property.name}</p>
              <p className="text-xs text-neutral-500">
                Provisioning for your stay
              </p>
            </div>
            <Link
              href={`/order/${token}/cart`}
              className="text-sm font-medium text-neutral-900"
            >
              <CartBadge />
            </Link>
          </div>
        </header>
        <div className="mx-auto max-w-3xl px-4 py-8">{children}</div>
        <footer className="mx-auto flex max-w-3xl gap-4 px-4 pb-8 text-xs text-neutral-400">
          <Link href="/privacy" className="hover:text-neutral-600">
            Privacy Policy
          </Link>
          <Link href="/terms" className="hover:text-neutral-600">
            Terms and Conditions
          </Link>
        </footer>
      </div>
    </CartProvider>
  );
}

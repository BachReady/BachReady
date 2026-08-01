import { CartSummary } from "./cart-summary";

type Params = Promise<{ token: string }>;

export default async function CartPage({ params }: { params: Params }) {
  const { token } = await params;
  return <CartSummary token={token} />;
}

import { AccountOrderClient } from "@/components/account-order-client";

export const dynamic = "force-dynamic";

export default async function AccountOrderPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = await params;
  return <AccountOrderClient orderNumber={orderNumber} />;
}

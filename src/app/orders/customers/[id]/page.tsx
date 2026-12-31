import { notFound } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { CustomerOrders } from "@/components/CustomerOrders";
import { Info, InfoGrid, LinkButton, PageHeader, Unset } from "@/components/ui";
import { listCustomers, listOrders } from "@/lib/orderStore";

export const dynamic = "force-dynamic";
/** Never the person's name: a tab's title stays in the browser's history. */
export const metadata = { title: "Customer — Atelier" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAccess("orders", "view");
  const { id } = await params;
  const [customers, orders] = await Promise.all([listCustomers(), listOrders({ customerId: id })]);
  const customer = customers.find((c) => c.id === id);
  if (!customer) notFound();
  return (
    <div className="space-y-[18px]">
      <PageHeader title="Customer" meta={customer.name} actions={<LinkButton href="/orders">Back to Orders</LinkButton>} />
      <section className="ov-card m-section min-w-0" aria-label="Details">
        <InfoGrid cols={4}>
          <Info label="Phone">{customer.phone ?? <Unset />}</Info>
          <Info label="Email">{customer.email ?? <Unset />}</Info>
          <Info label="Address">{customer.address ?? <Unset />}</Info>
          <Info label="Notes">{customer.notes ?? <Unset />}</Info>
        </InfoGrid>
      </section>
      <CustomerOrders orders={orders} />
    </div>
  );
}

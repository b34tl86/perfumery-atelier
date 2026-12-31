import { attrUrl, cssUrl, PRINT_AFTER_FONT_SCRIPT } from "./brandAssets";
import { money } from "./currency";
import { orderNumber, orderTotals, perfumeSize, type OrderFull } from "./orders";

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const longDay = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** A page to print for the customer. It never says what the bottles cost, which batch they are from, or a private note. */
export function receiptHtml(order: OrderFull, house: { name: string; fontUrl?: string; logoUrl?: string }): string {
  const t = orderTotals(order);
  const state = order.status === "cancelled" ? `Cancelled${order.refundedOn ? `, money returned ${longDay(order.refundedOn)}` : ""}` : order.paidOn ? `Paid ${longDay(order.paidOn)}${order.paymentMethod ? `, ${order.paymentMethod}` : ""}` : "Not paid";
  const sums: [string, string][] = [
    ...(order.discountAed || order.shippingAed || order.vatAed ? [["Perfumes", money(t.subtotal)] as [string, string]] : []),
    ...(order.discountAed ? [["Discount", `−${money(order.discountAed)}`] as [string, string]] : []),
    ...(order.shippingAed ? [["Delivery", money(order.shippingAed)] as [string, string]] : []),
    ...(order.vatAed ? [["VAT", money(order.vatAed)] as [string, string]] : []),
  ];
  const title = `${house.name || "Atelier"} ${orderNumber(order.number)}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  @page { size: A5; margin: 14mm; }
  body { font: 12px/1.5 -apple-system, "Segoe UI", system-ui, sans-serif; color: #111; max-width: 120mm; margin: 0 auto; }
  h1 { font-size: 18px; font-weight: 500; margin: 0 0 6mm; }
  .head { display: flex; justify-content: space-between; gap: 8mm; margin-bottom: 6mm; }
  table { border-collapse: collapse; width: 100%; }
  th, td { padding: 6px 0; text-align: left; vertical-align: top; border-bottom: 1px solid #ddd; }
  th { font-weight: 500; color: #666; }
  .r { text-align: right; padding-left: 10px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  tfoot td { border: 0; padding: 3px 0; }
  tfoot tr:first-child td { padding-top: 10px; }
  .total td { font-size: 15px; font-weight: 600; padding-top: 6px; }
  .state { margin-top: 6mm; }${house.fontUrl ? `\n  @font-face { font-family: "Atelier Print"; src: url("${cssUrl(house.fontUrl)}"); }\n  body { font-family: "Atelier Print", -apple-system, "Segoe UI", system-ui, sans-serif; }` : ""}
</style></head><body>
${house.logoUrl ? `<img src="${attrUrl(house.logoUrl)}" alt="" style="height:14mm;margin-bottom:4mm">\n` : ""}<h1>${esc(house.name || "Receipt")}</h1>
<div class="head"><div>Order ${orderNumber(order.number)}<br>${longDay(order.date)}</div>${order.customer ? `<div style="text-align:right">${esc(order.customer.name)}</div>` : ""}</div>
<table><thead><tr><th>Perfume</th><th class="r">Bottles</th><th class="r">Each</th><th class="r">Amount</th></tr></thead>
<tbody>${order.items.map((i) => `<tr><td>${esc(perfumeSize(i))}</td><td class="r">${i.qty}</td><td class="r">${money(i.unitPriceAed)}</td><td class="r">${money(i.qty * i.unitPriceAed)}</td></tr>`).join("")}</tbody>
<tfoot>${sums.map(([label, value]) => `<tr><td colspan="3" class="r">${label}</td><td class="r">${value}</td></tr>`).join("")}
<tr class="total"><td colspan="3" class="r">Total</td><td class="r">${money(t.total)}</td></tr></tfoot></table>
<p class="state">${esc(state)}</p>
${house.fontUrl ? PRINT_AFTER_FONT_SCRIPT : `<script>window.addEventListener("load", () => { window.focus(); window.print(); });<\/script>`}
</body></html>`;
}

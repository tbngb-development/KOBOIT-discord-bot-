import type { DiscordEmbed, DiscordEmbedField } from "../discord/embed.types";
import type { PaymentCompletedEvent } from "../events/contracts/payment-completed";

/** Money is stored as integer paisa in KOOI; Discord shows a formatted string. */
function formatMoney(amountPaisa: number, currency: string): string {
  const symbol = currency === "INR" ? "₹" : `${currency} `;
  return `${symbol}${(amountPaisa / 100).toFixed(2)}`;
}

/**
 * Renders ONLY the operational allow-list of fields from a validated event.
 * Unknown/smuggled fields never reach this function (sensitive-data guard runs
 * earlier), and Razorpay IDs are intentionally omitted when not provided.
 */
export function buildPaymentCompletedEmbed(
  event: PaymentCompletedEvent,
  dashboardUrl: string,
): DiscordEmbed {
  const { data } = event;
  const fields: DiscordEmbedField[] = [
    { name: "Tenant", value: `${data.tenantName} (\`${data.tenantId}\`)` },
    { name: "Amount", value: formatMoney(data.amountPaisa, data.currency) },
    { name: "Purpose", value: data.purpose },
    { name: "Recharge ID", value: `\`${data.rechargeId}\`` },
  ];

  if (data.razorpayPaymentId) {
    fields.push({ name: "Razorpay payment ID", value: data.razorpayPaymentId });
  }
  if (data.razorpayOrderId) {
    fields.push({ name: "Order ID", value: data.razorpayOrderId });
  }
  if (data.paymentMethod) {
    fields.push({ name: "Payment method", value: data.paymentMethod });
  }

  return {
    title: "💰 Payment received",
    color: 0x2ecc71,
    url: dashboardUrl,
    timestamp: event.occurredAt,
    fields,
    footer: { text: "KOOI internal notification" },
  };
}

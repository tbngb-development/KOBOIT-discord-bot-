import { z } from "zod";
import { baseEnvelopeSchema } from "../event-validator";

export const PAYMENT_COMPLETED_EVENT = "payment.completed" as const;

export const paymentCompletedDataSchema = z.object({
  tenantName: z.string().min(1),
  tenantId: z.string().min(1),
  rechargeId: z.string().min(1),
  razorpayOrderId: z.string().min(1).optional(),
  razorpayPaymentId: z.string().min(1).optional(),
  amountPaisa: z.number().int().nonnegative(),
  currency: z.string().min(1),
  purpose: z.enum(["ONBOARDING", "WALLET_TOPUP"]),
  paymentMethod: z.string().min(1).optional(),
  dashboardPath: z.string().startsWith("/"),
});

export const paymentCompletedEventSchema = baseEnvelopeSchema.extend({
  eventType: z.literal(PAYMENT_COMPLETED_EVENT),
  eventVersion: z.literal(1),
  data: paymentCompletedDataSchema,
});

export type PaymentCompletedEvent = z.infer<typeof paymentCompletedEventSchema>;

import { z } from "zod";
import { baseEnvelopeSchema } from "../event-validator";

export const WALLET_LOW_BALANCE_EVENT = "wallet.low_balance" as const;

export const walletLowBalanceDataSchema = z.object({
  tenantName: z.string().min(1),
  tenantId: z.string().min(1),
  balancePaisa: z.number().int().nonnegative(),
  thresholdPaisa: z.number().int().nonnegative(),
  dashboardPath: z.string().startsWith("/"),
});

export const walletLowBalanceEventSchema = baseEnvelopeSchema.extend({
  eventType: z.literal(WALLET_LOW_BALANCE_EVENT),
  eventVersion: z.literal(1),
  data: walletLowBalanceDataSchema,
});

export type WalletLowBalanceEvent = z.infer<typeof walletLowBalanceEventSchema>;

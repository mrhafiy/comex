import { piFromUsd } from "../lib/money";
import { session, api } from "./session.svelte";
import { market } from "./market.svelte";

export const PAID_NOT_SAVED =
  "Your payment went through, but we couldn't save your order. Please contact us.";

export function requestPiPayment(
  usdAmount: number,
  memo: string,
  metadata: Record<string, unknown>
): Promise<{ ref: string; paymentId: string }> {
  return new Promise((resolve, reject) => {
    if (!window.Pi) return reject(new Error("Open inside Pi Browser to pay."));
    const post = (b: Record<string, unknown>) => api.post("/api/payment", b);
    window.Pi.createPayment(
      { amount: piFromUsd(usdAmount, market.piUsdRate), memo, metadata },
      {
        onReadyForServerApproval: async (paymentId) => {
          const r = await post({ action: "approve", paymentId });
          if (!r.ok) {
            const d = await r.json().catch(() => ({}));
            reject(new Error(d.error || "Approval failed."));
          }
        },
        onReadyForServerCompletion: async (paymentId, txid) => {
          let ref = txid;
          const r = await post({
            action: "complete",
            paymentId,
            txid,
            userWallet: session.wallet.trim()
          });
          const d = await r.json().catch(() => ({}));
          if (d.mintTxHash && d.mintTxHash !== "PI_PAID_PENDING_WALLET") {
            ref = d.mintTxHash;
          }
          resolve({ ref, paymentId });
        },
        onCancel: () => reject(new Error("Payment cancelled.")),
        onError: () => reject(new Error("Payment failed."))
      }
    );
  });
}

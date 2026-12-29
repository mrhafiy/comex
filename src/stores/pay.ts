// Asking Pi to take a payment, with the server's approval and completion steps.
import { piFromUsd } from "../lib/money";
import { session, api } from "./session.svelte";
import { market } from "./market.svelte";

export const PAID_NOT_SAVED = "Your payment went through, but we couldn't save your order. Please contact us from Help.";
export const PRICE_MOVED = "The price just went up, so nothing was charged. Please check the new price.";

export function requestPiPayment(usdAmount: number, memo: string, metadata: Record<string, unknown>): Promise<{ ref: string; paymentId: string }> {
  return new Promise((resolve, reject) => {
    if (!window.Pi) return reject(new Error("Open inside Pi Browser to pay."));
    if (!market.piUsdRate) return reject(new Error("Pi price isn't available right now. Please try again shortly."));
    const post = (body: Record<string, unknown>) => api.post("/api/payment", body);
    window.Pi.createPayment(
      { amount: piFromUsd(usdAmount, market.piUsdRate), memo, metadata },
      {
        onReadyForServerApproval: async (paymentId) => {
          try {
            const r = await post({ action: "approve", paymentId });
            if (!r.ok) reject(new Error((await r.json()).error || "Something went wrong. Please try again."));
          } catch {
            reject(new Error("Something went wrong. Please try again."));
          }
        },
        onReadyForServerCompletion: async (paymentId, txid) => {
          // The customer has paid by now, so always carry on and record the order.
          // The server checks the payment again before giving any credit.
          let ref = txid;
          try {
            const r = await post({ action: "complete", paymentId, txid, userWallet: session.wallet.trim() });
            const d = await r.json();
            if (d.mintTxHash && d.mintTxHash !== "PI_PAID_PENDING_WALLET") ref = d.mintTxHash;
          } catch {}
          resolve({ ref, paymentId });
        },
        onCancel: () => reject(new Error("Payment cancelled.")),
        onError: () => reject(new Error("Something went wrong. Please try again."))
      }
    );
  });
}

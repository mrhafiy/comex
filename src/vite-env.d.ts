// Plain .ts files get $state and $derived from the next line.
/// <reference types="svelte" />
/// <reference types="vite/client" />
declare const __APP_VERSION__: string;

interface PiPaymentCallbacks {
  onReadyForServerApproval: (paymentId: string) => void;
  onReadyForServerCompletion: (paymentId: string, txid: string) => void;
  onCancel: (paymentId: string) => void;
  onError: (error: Error, payment?: unknown) => void;
}
// Pi's Subscription contract (Testnet). Whole numbers are passed as text.
interface PiSubscriptionSdk {
  subscribe: (subscriber: string, serviceId: string, autoRenew: boolean, periods: string) => Promise<unknown>;
  cancel: (subscriber: string, subscriptionId: string) => Promise<unknown>;
  toggleAutoRenew: (subscriber: string, subscriptionId: string, periods: string) => Promise<unknown>;
  extendSubscription: (subscriber: string, subscriptionId: string, periods: string) => Promise<unknown>;
  process: (merchant: string, serviceId: string, offset: string, limit: string) => Promise<unknown>;
}
interface Window {
  Pi?: {
    SmartContract?: {
      Subscription?: PiSubscriptionSdk;
      pollTransaction?: (hash: string) => Promise<{ status: string }>;
    };
    init: (opts: { version: string; sandbox: boolean }) => void;
    authenticate: (scopes: string[], onIncomplete: (p: any) => void) => Promise<any>;
    createPayment: (data: { amount: number; memo: string; metadata: Record<string, unknown> }, callbacks: PiPaymentCallbacks) => void;
  };
}

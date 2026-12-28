/// <reference types="vite/client" />
declare const __APP_VERSION__: string;

interface PiPaymentCallbacks {
  onReadyForServerApproval: (paymentId: string) => void;
  onReadyForServerCompletion: (paymentId: string, txid: string) => void;
  onCancel: (paymentId: string) => void;
  onError: (error: Error, payment?: unknown) => void;
}
interface Window {
  Pi?: {
    init: (opts: { version: string; sandbox: boolean }) => void;
    authenticate: (scopes: string[], onIncomplete: (p: any) => void) => Promise<any>;
    createPayment: (data: { amount: number; memo: string; metadata: Record<string, unknown> }, callbacks: PiPaymentCallbacks) => void;
  };
}

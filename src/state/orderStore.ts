import { create } from 'zustand';

export type Method = 'vietqr' | 'momo' | 'zalopay';
export type Status = 'IDLE' | 'PENDING' | 'PAID' | 'FAILED';
export type FailureReason =
  | 'MERCHANT_TIMEOUT'
  | 'SIGNATURE_INVALID'
  | 'GATEWAY_DECLINED'
  | 'AMOUNT_MISMATCH'
  | 'BANK_REJECT'
  | 'USER_CANCEL';

type OrderState = {
  amount: number;
  method: Method;
  orderId: string | null;
  status: Status;
  expiresAt: number | null;
  failureReason: FailureReason | null;
  setAmount: (a: number) => void;
  setMethod: (m: Method) => void;
  setOrder: (id: string | null, status?: Status, expiresAt?: number | null) => void;
  setStatus: (s: Status, reason?: FailureReason | null) => void;
  reset: () => void;
};

export const useOrderStore = create<OrderState>((set) => ({
  amount: 50000,
  method: 'vietqr',
  orderId: null,
  status: 'IDLE',
  expiresAt: null,
  failureReason: null,
  setAmount: (amount) => set({ amount }),
  setMethod: (method) => set({ method }),
  setOrder: (orderId, status = 'PENDING', expiresAt = null) =>
    set({ orderId, status, expiresAt, failureReason: null }),
  setStatus: (status, reason = null) => set({ status, failureReason: reason }),
  reset: () => set({ orderId: null, status: 'IDLE', expiresAt: null, failureReason: null }),
}));

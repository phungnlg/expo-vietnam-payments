import { create } from 'zustand';

export type Method = 'vietqr' | 'momo' | 'zalopay';
export type Status = 'IDLE' | 'PENDING' | 'PAID' | 'FAILED';

type OrderState = {
  amount: number;
  method: Method;
  orderId: string | null;
  status: Status;
  setAmount: (a: number) => void;
  setMethod: (m: Method) => void;
  setOrder: (id: string | null, status?: Status) => void;
  setStatus: (s: Status) => void;
  reset: () => void;
};

export const useOrderStore = create<OrderState>((set) => ({
  amount: 50000,
  method: 'vietqr',
  orderId: null,
  status: 'IDLE',
  setAmount: (amount) => set({ amount }),
  setMethod: (method) => set({ method }),
  setOrder: (orderId, status = 'PENDING') => set({ orderId, status }),
  setStatus: (status) => set({ status }),
  reset: () => set({ orderId: null, status: 'IDLE' }),
}));

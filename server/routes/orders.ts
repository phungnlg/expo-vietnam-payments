import { Router } from 'express';

export type OrderStatus = 'PENDING' | 'PAID' | 'FAILED';
export type FailureReason =
  | 'MERCHANT_TIMEOUT'
  | 'SIGNATURE_INVALID'
  | 'GATEWAY_DECLINED'
  | 'AMOUNT_MISMATCH'
  | 'BANK_REJECT'
  | 'USER_CANCEL';

export type Order = {
  id: string;
  amount: number;
  method: 'momo' | 'zalopay' | 'vietqr';
  status: OrderStatus;
  createdAt: number;
  expiresAt: number;
  failureReason?: FailureReason;
  raw?: unknown;
};

export const ORDER_TTL_MS = 60_000;

export const orders = new Map<string, Order>();

export const createOrder = (init: Omit<Order, 'createdAt' | 'expiresAt' | 'status'> & { status?: OrderStatus }): Order => {
  const now = Date.now();
  const order: Order = {
    ...init,
    status: init.status ?? 'PENDING',
    createdAt: now,
    expiresAt: now + ORDER_TTL_MS,
  };
  orders.set(order.id, order);
  return order;
};

const expireIfStale = (order: Order): Order => {
  if (order.status === 'PENDING' && Date.now() > order.expiresAt) {
    order.status = 'FAILED';
    order.failureReason = 'MERCHANT_TIMEOUT';
  }
  return order;
};

export const settle = (
  id: string,
  next: OrderStatus,
  patch: { failureReason?: FailureReason; raw?: unknown } = {},
): Order | null => {
  const order = orders.get(id);
  if (!order) return null;
  if (order.status !== 'PENDING') return order;
  order.status = next;
  if (patch.failureReason) order.failureReason = patch.failureReason;
  if (patch.raw !== undefined) order.raw = patch.raw;
  return order;
};

export const ordersRouter = Router();

ordersRouter.get('/:id', (req, res) => {
  const order = orders.get(req.params.id);
  if (!order) return res.status(404).json({ error: 'not_found' });
  res.json(expireIfStale(order));
});

ordersRouter.get('/', (_req, res) => {
  const all = Array.from(orders.values()).map(expireIfStale).sort((a, b) => b.createdAt - a.createdAt);
  res.json(all);
});

ordersRouter.post('/:id/cancel', (req, res) => {
  const order = orders.get(req.params.id);
  if (!order) return res.status(404).json({ error: 'not_found' });
  const updated = settle(order.id, 'FAILED', { failureReason: 'USER_CANCEL' });
  res.json(updated);
});

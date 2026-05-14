import { Router } from 'express';

export type OrderStatus = 'PENDING' | 'PAID' | 'FAILED';
export type Order = {
  id: string;
  amount: number;
  method: 'momo' | 'zalopay' | 'vietqr';
  status: OrderStatus;
  createdAt: number;
  raw?: unknown;
};

export const orders = new Map<string, Order>();

export const ordersRouter = Router();

ordersRouter.get('/:id', (req, res) => {
  const order = orders.get(req.params.id);
  if (!order) return res.status(404).json({ error: 'not_found' });
  res.json(order);
});

ordersRouter.get('/', (_req, res) => {
  res.json(Array.from(orders.values()).sort((a, b) => b.createdAt - a.createdAt));
});

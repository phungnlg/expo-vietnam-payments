import { Router } from 'express';
import { createOrder, settle, orders, type Order } from './orders';

const ordersGet = (id: string) => orders.get(id);

const ACCT = process.env.VIETQR_ACCT ?? '0123456789';
const BANK_BIN = process.env.VIETQR_BANK_BIN ?? '970436';

export const vietqrRouter = Router();

vietqrRouter.post('/create', (req, res) => {
  const amount = Number(req.body?.amount ?? 50000);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'invalid_amount' });
  }
  const orderId = `VQR_${Date.now()}`;
  const order: Order = createOrder({ id: orderId, amount, method: 'vietqr' });
  res.json({
    orderId: order.id,
    amount: order.amount,
    bankBin: BANK_BIN,
    accountNumber: ACCT,
    addInfo: orderId,
    expiresAt: order.expiresAt,
  });
});

// Simulated bank reconciliation webhook (Casso/Sepay style).
// Real payload format would include: bank txn id, amount, content (addInfo), timestamp, signature.
vietqrRouter.post('/webhook', (req, res) => {
  const { addInfo, amount } = req.body ?? {};
  if (!addInfo) return res.status(400).json({ error: 'missing_addInfo' });
  const id = String(addInfo);
  const existing = ordersGet(id);
  if (!existing) return res.status(404).json({ error: 'order_not_found' });
  if (existing.status !== 'PENDING') {
    return res.json({ ok: false, reason: 'terminal_state', status: existing.status });
  }
  if (existing.amount !== Number(amount)) {
    settle(id, 'FAILED', { failureReason: 'AMOUNT_MISMATCH', raw: req.body });
    return res.json({ ok: false, reason: 'amount_mismatch' });
  }
  settle(id, 'PAID', { raw: req.body });
  res.json({ ok: true });
});

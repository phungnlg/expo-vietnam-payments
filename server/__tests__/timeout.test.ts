import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import express from 'express';
import { ordersRouter, orders, createOrder, settle, ORDER_TTL_MS } from '../routes/orders';
import { vietqrRouter } from '../routes/vietqr';

const buildApp = () => {
  const app = express();
  app.use(express.json());
  app.use('/orders', ordersRouter);
  app.use('/vietqr', vietqrRouter);
  return app;
};

const reset = () => orders.clear();

test('createOrder stamps expiresAt = createdAt + 60s', () => {
  reset();
  const before = Date.now();
  const o = createOrder({ id: 'T1', amount: 50000, method: 'vietqr' });
  const after = Date.now();
  assert.equal(o.status, 'PENDING');
  assert.ok(o.expiresAt - o.createdAt === ORDER_TTL_MS);
  assert.ok(o.createdAt >= before && o.createdAt <= after);
});

test('GET /orders/:id flips PENDING -> FAILED+MERCHANT_TIMEOUT after expiry', async () => {
  reset();
  const o = createOrder({ id: 'T2', amount: 50000, method: 'vietqr' });
  o.expiresAt = Date.now() - 1;
  const res = await request(buildApp()).get('/orders/T2').expect(200);
  assert.equal(res.body.status, 'FAILED');
  assert.equal(res.body.failureReason, 'MERCHANT_TIMEOUT');
});

test('GET /orders/:id keeps PENDING when within TTL', async () => {
  reset();
  createOrder({ id: 'T3', amount: 50000, method: 'vietqr' });
  const res = await request(buildApp()).get('/orders/T3').expect(200);
  assert.equal(res.body.status, 'PENDING');
  assert.equal(res.body.failureReason, undefined);
});

test('PAID order survives expiry sweep (no override)', async () => {
  reset();
  const o = createOrder({ id: 'T4', amount: 50000, method: 'momo' });
  settle('T4', 'PAID', { raw: { ok: true } });
  o.expiresAt = Date.now() - 1;
  const res = await request(buildApp()).get('/orders/T4').expect(200);
  assert.equal(res.body.status, 'PAID');
  assert.equal(res.body.failureReason, undefined);
});

test('USER_CANCEL before TTL not overridden by MERCHANT_TIMEOUT', async () => {
  reset();
  const o = createOrder({ id: 'T5', amount: 50000, method: 'vietqr' });
  await request(buildApp()).post('/orders/T5/cancel').expect(200);
  o.expiresAt = Date.now() - 1;
  const res = await request(buildApp()).get('/orders/T5').expect(200);
  assert.equal(res.body.status, 'FAILED');
  assert.equal(res.body.failureReason, 'USER_CANCEL');
});

test('settle is idempotent - second call no-ops on terminal state', () => {
  reset();
  createOrder({ id: 'T6', amount: 50000, method: 'zalopay' });
  settle('T6', 'PAID', { raw: { first: true } });
  settle('T6', 'FAILED', { failureReason: 'GATEWAY_DECLINED', raw: { second: true } });
  const o = orders.get('T6')!;
  assert.equal(o.status, 'PAID');
  assert.deepEqual(o.raw, { first: true });
  assert.equal(o.failureReason, undefined);
});

test('settle returns null for unknown order', () => {
  reset();
  assert.equal(settle('GHOST', 'PAID'), null);
});

test('VietQR webhook flips PENDING -> PAID before expiry', async () => {
  reset();
  await request(buildApp()).post('/vietqr/create').send({ amount: 100000 }).expect(200);
  const id = Array.from(orders.keys())[0];
  await request(buildApp()).post('/vietqr/webhook').send({ addInfo: id, amount: 100000 }).expect(200);
  assert.equal(orders.get(id)!.status, 'PAID');
});

test('VietQR webhook with mismatched amount -> FAILED+AMOUNT_MISMATCH', async () => {
  reset();
  await request(buildApp()).post('/vietqr/create').send({ amount: 100000 }).expect(200);
  const id = Array.from(orders.keys())[0];
  const res = await request(buildApp()).post('/vietqr/webhook').send({ addInfo: id, amount: 50000 }).expect(200);
  assert.equal(res.body.ok, false);
  const o = orders.get(id)!;
  assert.equal(o.status, 'FAILED');
  assert.equal(o.failureReason, 'AMOUNT_MISMATCH');
});

test('VietQR webhook on expired order rejected (order already FAILED)', async () => {
  reset();
  await request(buildApp()).post('/vietqr/create').send({ amount: 100000 }).expect(200);
  const id = Array.from(orders.keys())[0];
  // Expire it via GET
  orders.get(id)!.expiresAt = Date.now() - 1;
  await request(buildApp()).get(`/orders/${id}`).expect(200);
  // Now late webhook arrives - should be ignored (terminal state)
  await request(buildApp()).post('/vietqr/webhook').send({ addInfo: id, amount: 100000 }).expect(200);
  const o = orders.get(id)!;
  assert.equal(o.status, 'FAILED');
  assert.equal(o.failureReason, 'MERCHANT_TIMEOUT');
});

test('VietQR /create rejects invalid amount', async () => {
  reset();
  await request(buildApp()).post('/vietqr/create').send({ amount: -100 }).expect(400);
  await request(buildApp()).post('/vietqr/create').send({ amount: 'abc' }).expect(400);
  await request(buildApp()).post('/vietqr/create').send({ amount: 0 }).expect(400);
});

test('Cancel returns 404 for unknown order', async () => {
  reset();
  await request(buildApp()).post('/orders/GHOST/cancel').expect(404);
});

test('GET /orders sweeps all stale orders lazily', async () => {
  reset();
  const a = createOrder({ id: 'A', amount: 1000, method: 'vietqr' });
  const b = createOrder({ id: 'B', amount: 2000, method: 'momo' });
  a.expiresAt = Date.now() - 1;
  b.expiresAt = Date.now() - 1;
  const res = await request(buildApp()).get('/orders').expect(200);
  const statuses = res.body.map((o: { status: string }) => o.status);
  assert.deepEqual(statuses.sort(), ['FAILED', 'FAILED']);
});

import express from 'express';
import { momoRouter } from './routes/momo';
import { zalopayRouter } from './routes/zalopay';
import { ordersRouter } from './routes/orders';
import { vietqrRouter } from './routes/vietqr';

const app = express();
app.use(express.json());

app.use('/momo', momoRouter);
app.use('/zalopay', zalopayRouter);
app.use('/vietqr', vietqrRouter);
app.use('/orders', ordersRouter);

app.get('/health', (_req, res) => res.json({ ok: true, ts: Date.now() }));

const PORT = Number(process.env.PORT ?? 3000);
app.listen(PORT, () => {
  console.log(`[server] listening on :${PORT}`);
});

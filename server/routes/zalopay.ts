import { Router } from 'express';
import axios from 'axios';
import { hmacSha256 } from '../utils/sign';
import { createOrder, settle } from './orders';

// ZaloPay sandbox creds (from https://docs.zalopay.vn).
const APP_ID = process.env.ZALOPAY_APP_ID ?? '2553';
const KEY1 = process.env.ZALOPAY_KEY1 ?? 'PcY4iZIKFCIdgZvA6ueMcMHHUbRLYjPL';
const KEY2 = process.env.ZALOPAY_KEY2 ?? 'kLtgPl8HHhfvMuDHPwKfgfsY4Ydm9eIz';
const ENDPOINT = 'https://sb-openapi.zalopay.vn/v2/create';
const PUBLIC_URL = process.env.PUBLIC_URL ?? 'https://example.com';
const APP_SCHEME = process.env.APP_SCHEME ?? 'vnpay://';

const ymd = (d: Date): string => {
  const yy = String(d.getFullYear()).slice(2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
};

export const zalopayRouter = Router();

zalopayRouter.post('/create', async (req, res) => {
  const amount = Number(req.body?.amount ?? 50000);
  const apptransid = `${ymd(new Date())}_${Date.now()}`;
  const appuser = req.body?.appuser ?? 'demo_user';
  const apptime = Date.now();
  const item = '[]';
  const embeddata = JSON.stringify({ redirecturl: `${APP_SCHEME}result?orderId=${apptransid}` });
  const description = req.body?.description ?? 'POC payment';

  const raw = `${APP_ID}|${apptransid}|${appuser}|${amount}|${apptime}|${embeddata}|${item}`;
  const mac = hmacSha256(KEY1, raw);

  const body: Record<string, string | number> = {
    app_id: Number(APP_ID),
    app_trans_id: apptransid,
    app_user: appuser,
    amount,
    app_time: apptime,
    embed_data: embeddata,
    item,
    description,
    bank_code: '',
    callback_url: `${PUBLIC_URL}/zalopay/callback`,
    mac,
  };

  const order = createOrder({ id: apptransid, amount, method: 'zalopay' });

  if (process.env.MOCK === '1') {
    setTimeout(() => settle(apptransid, 'PAID', { raw: { mock: true } }), 5000);
    return res.json({
      orderId: apptransid,
      orderUrl: `https://sb-openapi.zalopay.vn/v2/orders/${apptransid}`,
      expiresAt: order.expiresAt,
      raw: { mock: true, mac },
    });
  }

  try {
    const r = await axios.post(ENDPOINT, body, { timeout: 10000 });
    res.json({
      orderId: apptransid,
      orderUrl: r.data?.order_url,
      zptranstoken: r.data?.zp_trans_token,
      expiresAt: order.expiresAt,
      raw: r.data,
    });
  } catch (e: any) {
    settle(apptransid, 'FAILED', { failureReason: 'GATEWAY_DECLINED', raw: e?.response?.data ?? e?.message });
    res.status(500).json({ error: 'zalopay_create_failed', detail: e?.response?.data ?? e?.message });
  }
});

zalopayRouter.post('/callback', (req, res) => {
  const { data, mac, type } = req.body ?? {};
  const expected = hmacSha256(KEY2, String(data ?? ''));
  if (expected !== mac) {
    return res.json({ return_code: -1, return_message: 'mac_invalid' });
  }
  try {
    const parsed = JSON.parse(String(data));
    const id = parsed.app_trans_id;
    if (Number(type) === 1) {
      settle(id, 'PAID', { raw: parsed });
    } else {
      settle(id, 'FAILED', { failureReason: 'GATEWAY_DECLINED', raw: parsed });
    }
    res.json({ return_code: 1, return_message: 'success' });
  } catch (e: any) {
    res.json({ return_code: 0, return_message: e?.message ?? 'parse_failed' });
  }
});

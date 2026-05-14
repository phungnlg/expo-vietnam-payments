import { Router } from 'express';
import axios from 'axios';
import { hmacSha256, buildRawString } from '../utils/sign';
import { orders, type Order } from './orders';

// MoMo sandbox creds (from https://developers.momo.vn).
const PARTNER_CODE = process.env.MOMO_PARTNER_CODE ?? 'MOMOBKUN20180529';
const ACCESS_KEY = process.env.MOMO_ACCESS_KEY ?? 'klm05TvNBzhg7h7j';
const SECRET_KEY = process.env.MOMO_SECRET_KEY ?? 'at67qH6mk8w5Y1nAyMoYKMWACiEi2bsa';
const ENDPOINT = 'https://test-payment.momo.vn/v2/gateway/api/create';
const PUBLIC_URL = process.env.PUBLIC_URL ?? 'https://example.com';
const APP_SCHEME = process.env.APP_SCHEME ?? 'vnpay://';

export const momoRouter = Router();

momoRouter.post('/create', async (req, res) => {
  const amount = Number(req.body?.amount ?? 50000);
  const orderId = `${PARTNER_CODE}_${Date.now()}`;
  const requestId = orderId;
  const orderInfo = req.body?.orderInfo ?? 'POC payment';
  const redirectUrl = `${APP_SCHEME}result?orderId=${orderId}`;
  const ipnUrl = `${PUBLIC_URL}/momo/ipn`;
  const extraData = '';
  const requestType = 'captureWallet';

  const raw = buildRawString(
    {
      accessKey: ACCESS_KEY,
      amount,
      extraData,
      ipnUrl,
      orderId,
      orderInfo,
      partnerCode: PARTNER_CODE,
      redirectUrl,
      requestId,
      requestType,
    },
    [
      'accessKey',
      'amount',
      'extraData',
      'ipnUrl',
      'orderId',
      'orderInfo',
      'partnerCode',
      'redirectUrl',
      'requestId',
      'requestType',
    ],
  );
  const signature = hmacSha256(SECRET_KEY, raw);

  const body = {
    partnerCode: PARTNER_CODE,
    accessKey: ACCESS_KEY,
    requestId,
    amount: String(amount),
    orderId,
    orderInfo,
    redirectUrl,
    ipnUrl,
    extraData,
    requestType,
    signature,
    lang: 'vi',
  };

  const order: Order = { id: orderId, amount, method: 'momo', status: 'PENDING', createdAt: Date.now() };
  orders.set(orderId, order);

  if (process.env.MOCK === '1') {
    setTimeout(() => {
      const o = orders.get(orderId);
      if (o) o.status = 'PAID';
    }, 5000);
    return res.json({
      orderId,
      payUrl: `https://test-payment.momo.vn/pay/store/${orderId}`,
      deeplink: `momo://app?action=payWithApp&orderId=${orderId}`,
      raw: { mock: true, signature },
    });
  }

  try {
    const r = await axios.post(ENDPOINT, body, { timeout: 10000 });
    res.json({ orderId, payUrl: r.data?.payUrl, deeplink: r.data?.deeplink, raw: r.data });
  } catch (e: any) {
    res.status(500).json({ error: 'momo_create_failed', detail: e?.response?.data ?? e?.message });
  }
});

momoRouter.post('/ipn', (req, res) => {
  const {
    accessKey = ACCESS_KEY,
    amount,
    extraData,
    message,
    orderId,
    orderInfo,
    orderType,
    partnerCode,
    payType,
    requestId,
    responseTime,
    resultCode,
    transId,
    signature,
  } = req.body ?? {};

  const raw = buildRawString(
    {
      accessKey,
      amount,
      extraData,
      message,
      orderId,
      orderInfo,
      orderType,
      partnerCode,
      payType,
      requestId,
      responseTime,
      resultCode,
      transId,
    },
    [
      'accessKey',
      'amount',
      'extraData',
      'message',
      'orderId',
      'orderInfo',
      'orderType',
      'partnerCode',
      'payType',
      'requestId',
      'responseTime',
      'resultCode',
      'transId',
    ],
  );
  const expected = hmacSha256(SECRET_KEY, raw);
  const valid = expected === signature;

  const order = orders.get(orderId);
  if (order && valid) {
    order.status = Number(resultCode) === 0 ? 'PAID' : 'FAILED';
    order.raw = req.body;
  }
  res.json({ status: valid ? 'ok' : 'invalid_signature' });
});

import { Linking } from 'react-native';
import { api } from '../api/client';

export type ZaloPayCreateResp = {
  orderId: string;
  orderUrl?: string;
  expiresAt?: number;
};

export const createZaloPayOrder = async (amount: number, description = 'POC'): Promise<ZaloPayCreateResp> => {
  const r = await api.post<ZaloPayCreateResp>('/zalopay/create', { amount, description });
  return r.data;
};

export const openZaloPay = async (resp: ZaloPayCreateResp): Promise<boolean> => {
  if (!resp.orderUrl) return false;
  try {
    await Linking.openURL(resp.orderUrl);
    return true;
  } catch {
    return false;
  }
};

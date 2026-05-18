import { Linking } from 'react-native';
import { api } from '../api/client';

export type MomoCreateResp = {
  orderId: string;
  payUrl?: string;
  deeplink?: string;
  expiresAt?: number;
};

export const createMomoOrder = async (amount: number, orderInfo = 'POC'): Promise<MomoCreateResp> => {
  const r = await api.post<MomoCreateResp>('/momo/create', { amount, orderInfo });
  return r.data;
};

export const openMomo = async (resp: MomoCreateResp): Promise<boolean> => {
  const url = resp.deeplink ?? resp.payUrl;
  if (!url) return false;
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
};

// VietQR (NAPAS 247) EMVCo TLV builder.
// Spec: https://vietqr.net/portal-service/resources/icons/qr_static_dynamic.pdf

export type VietQRBank = {
  bin: string;
  shortName: string;
  name: string;
};

export const BANKS: VietQRBank[] = [
  { bin: '970436', shortName: 'VCB', name: 'Vietcombank' },
  { bin: '970422', shortName: 'MB', name: 'MB Bank' },
  { bin: '970407', shortName: 'TCB', name: 'Techcombank' },
  { bin: '970418', shortName: 'BIDV', name: 'BIDV' },
  { bin: '970415', shortName: 'VTB', name: 'Vietinbank' },
  { bin: '970432', shortName: 'VPB', name: 'VPBank' },
  { bin: '970423', shortName: 'TPB', name: 'TPBank' },
  { bin: '970403', shortName: 'STB', name: 'Sacombank' },
  { bin: '970416', shortName: 'ACB', name: 'ACB' },
  { bin: '970454', shortName: 'VCCB', name: 'VietCapital Bank' },
];

const tlv = (id: string, value: string): string => {
  const len = value.length.toString().padStart(2, '0');
  return `${id}${len}${value}`;
};

// CRC16-CCITT-FALSE: poly 0x1021, init 0xFFFF, no reflect, no xorout.
const crc16 = (s: string): string => {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};

export type VietQRParams = {
  bankBin: string;
  accountNumber: string;
  amount?: number;
  addInfo?: string;
};

export const buildVietQR = ({ bankBin, accountNumber, amount, addInfo }: VietQRParams): string => {
  const merchantAccount = tlv('00', 'A000000727') + tlv('01', tlv('00', bankBin) + tlv('01', accountNumber)) + tlv('02', 'QRIBFTTA');

  let payload = '';
  payload += tlv('00', '01');
  payload += tlv('01', amount ? '12' : '11');
  payload += tlv('38', merchantAccount);
  payload += tlv('53', '704');
  if (amount) payload += tlv('54', String(Math.round(amount)));
  payload += tlv('58', 'VN');
  if (addInfo) payload += tlv('62', tlv('08', addInfo.slice(0, 25)));
  payload += '6304';
  return payload + crc16(payload);
};

export const vietqrImageUrl = ({ bankBin, accountNumber, amount, addInfo }: VietQRParams): string => {
  const params = new URLSearchParams();
  if (amount) params.set('amount', String(Math.round(amount)));
  if (addInfo) params.set('addInfo', addInfo);
  const bank = BANKS.find((b) => b.bin === bankBin)?.shortName.toLowerCase() ?? bankBin;
  return `https://img.vietqr.io/image/${bank}-${accountNumber}-compact.png?${params.toString()}`;
};

import { api } from '../api/client';

export type VietQRCreateResp = {
  orderId: string;
  amount: number;
  bankBin: string;
  accountNumber: string;
  addInfo: string;
  expiresAt: number;
};

export const createVietQROrder = async (amount: number): Promise<VietQRCreateResp> => {
  const r = await api.post<VietQRCreateResp>('/vietqr/create', { amount });
  return r.data;
};

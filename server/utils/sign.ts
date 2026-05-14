import crypto from 'node:crypto';

export const hmacSha256 = (key: string, raw: string): string =>
  crypto.createHmac('sha256', key).update(raw, 'utf8').digest('hex');

export const buildRawString = (fields: Record<string, string | number>, order: string[]): string =>
  order.map((k) => `${k}=${fields[k] ?? ''}`).join('&');

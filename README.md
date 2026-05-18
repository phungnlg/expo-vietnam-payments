# expo-vietnam-payments

Expo / React Native POC integrating 3 Vietnamese payment rails:

- **VietQR** (NAPAS 247 bank QR transfer, no SDK, EMVCo TLV + CRC16-CCITT)
- **MoMo** (e-wallet, server HMAC SHA256 sign, app deeplink)
- **ZaloPay** (e-wallet, server MAC SHA256 sign, app deeplink)

Stack: Expo SDK 54, TypeScript, Expo Router, Zustand, react-native-qrcode-svg, axios. Backend: Node.js + Express, in-memory order store, sandbox creds.

## Screenshots

Captured on Android emulator (Pixel, API 36.2) with `MOCK=1` backend.

| Home | VietQR (Vietcombank) | VietQR (MB) |
|---|---|---|
| ![home](screenshots/01_home.png) | ![vcb](screenshots/02_vietqr.png) | ![mb](screenshots/03_vietqr_mb.png) |

| MoMo selected | MoMo PENDING | MoMo PAID | ZaloPay PAID |
|---|---|---|---|
| ![momo-home](screenshots/04_home_momo.png) | ![momo-pending](screenshots/05_momo_pending.png) | ![momo-paid](screenshots/06_momo_paid.png) | ![zalopay-paid](screenshots/07_zalopay_paid.png) |

PENDING flips to PAID after backend mock IPN fires (5s) - simulates real MoMo/ZaloPay sandbox callback flow.

### 60s merchant-confirm timeout

| PENDING + live countdown | FAILED + MERCHANT_TIMEOUT |
|---|---|
| ![pending-countdown](screenshots/08_pending_countdown.png) | ![failed-timeout](screenshots/09_failed_timeout.png) |

Each order carries `expiresAt = createdAt + 60_000`. If no IPN / webhook lands within 60s, `GET /orders/:id` lazily flips state to `FAILED` with `failureReason="MERCHANT_TIMEOUT"`. Client polls every 3s, surfaces a live countdown plus a Cancel button (sets `USER_CANCEL`), then renders a typed reason on terminal state.

Failure taxonomy used by both server + client store:

`MERCHANT_TIMEOUT | SIGNATURE_INVALID | GATEWAY_DECLINED | AMOUNT_MISMATCH | BANK_REJECT | USER_CANCEL`

## Architecture

```
┌──────────────┐         ┌─────────────────────┐         ┌────────────┐
│  Expo App    │────────▶│  Express Backend    │────────▶│  MoMo /    │
│  (RN, TS)    │ /create │  (sign, IPN verify) │  HTTPS  │  ZaloPay   │
│              │◀────────│                     │◀────────│  Sandbox   │
└──────┬───────┘  poll   └─────────┬───────────┘   IPN   └────────────┘
       │ deeplink                  │                          
       ▼                           ▼                          
   MoMo / ZaloPay app        in-memory orders                 
```

VietQR creates a server-side order (`POST /vietqr/create`) so NAPAS 247 transfers can be reconciled against `addInfo` via the bank webhook stub (`POST /vietqr/webhook`); the QR payload itself (EMVCo TLV + CRC16-CCITT) is still built on-device and rendered with `react-native-qrcode-svg`.

## End-to-end flows

### VietQR (NAPAS 247)

```
┌─────┐                ┌─────────┐               ┌──────────┐          ┌─────────────┐
│ App │                │ Backend │               │ Bank App │          │ Casso/Sepay │
└──┬──┘                └────┬────┘               └────┬─────┘          └──────┬──────┘
   │ POST /vietqr/create    │                         │                       │
   │  {amount}              │                         │                       │
   │───────────────────────▶│                         │                       │
   │                        │ createOrder()           │                       │
   │                        │  expiresAt=+60s         │                       │
   │ {orderId, addInfo,     │                         │                       │
   │  bankBin, acct,        │                         │                       │
   │  expiresAt}            │                         │                       │
   │◀───────────────────────│                         │                       │
   │                                                                          │
   │ build EMVCo TLV + CRC16, render QR                                       │
   │                                                                          │
   │           ─── user scans QR ──▶                                          │
   │                                  │ transfer via NAPAS 247                │
   │                                  │ content = addInfo (= orderId)         │
   │                                  ├───────────▶ receiving bank            │
   │                                                       │                  │
   │                                                       │ tx notify        │
   │                                                       ├─────────────────▶│
   │                                                                          │
   │                        │      POST /vietqr/webhook                       │
   │                        │      {addInfo, amount, sig}                     │
   │                        │◀────────────────────────────────────────────────│
   │                        │ verify sig, match addInfo→orderId               │
   │                        │ amount-match guard:                             │
   │                        │   == → settle(PAID)                             │
   │                        │   != → settle(FAILED, AMOUNT_MISMATCH)          │
   │                        │                                                 │
   │ GET /orders/:id  (poll every 3s)                                         │
   │───────────────────────▶│ expireIfStale() if past expiresAt               │
   │ {status, failureReason}│                                                 │
   │◀───────────────────────│                                                 │
   │                                                                          │
   │ render: PAID / FAILED + reason  /  countdown ticks down                  │
```

### MoMo

```
┌─────┐         ┌─────────┐                    ┌──────────────┐         ┌──────────┐
│ App │         │ Backend │                    │ MoMo Gateway │         │ MoMo App │
└──┬──┘         └────┬────┘                    └──────┬───────┘         └────┬─────┘
   │ POST /momo/create                                │                      │
   │ {amount, orderInfo} │                            │                      │
   │────────────────────▶│                            │                      │
   │                     │ raw = "accessKey=..&amount=..&..&requestType=captureWallet"
   │                     │ signature = HMAC_SHA256(secretKey, raw)
   │                     │ createOrder(PENDING, expiresAt=+60s)
   │                     │                            │                      │
   │                     │ POST /v2/gateway/api/create                       │
   │                     │ {partnerCode, signature, ipnUrl, redirectUrl, ...}│
   │                     │───────────────────────────▶│                      │
   │                     │     {payUrl, deeplink}     │                      │
   │                     │◀───────────────────────────│                      │
   │ {orderId, deeplink, payUrl, expiresAt}           │                      │
   │◀────────────────────│                            │                      │
   │                                                                         │
   │ Linking.openURL(deeplink) ─────────────────────────────────────────────▶│
   │                                                                         │ user confirms
   │                                                  │◀─────────────────────│
   │                     │                            │ tx success
   │                     │ POST /momo/ipn             │
   │                     │ {signature, resultCode, amount, transId, ...}     │
   │                     │◀───────────────────────────│                      │
   │                     │ expected = HMAC_SHA256(secretKey, raw')
   │                     │   invalid sig → 400
   │                     │   unknown order → 404
   │                     │   resultCode=0 & amount==order.amount → settle(PAID)
   │                     │   resultCode=0 & amount!=order.amount → settle(FAILED, AMOUNT_MISMATCH)
   │                     │   resultCode!=0 → settle(FAILED, GATEWAY_DECLINED)
   │                                                                         │
   │ GET /orders/:id (every 3s, max 60s)                                     │
   │────────────────────▶│ expireIfStale → MERCHANT_TIMEOUT if past expiresAt│
   │ {status, reason}                                                        │
   │◀────────────────────│                                                   │
   │ render terminal state                                                   │
```

### ZaloPay

```
┌─────┐         ┌─────────┐                    ┌─────────────────┐      ┌─────────────┐
│ App │         │ Backend │                    │ ZaloPay Gateway │      │ ZaloPay App │
└──┬──┘         └────┬────┘                    └────────┬────────┘      └──────┬──────┘
   │ POST /zalopay/create                               │                      │
   │ {amount, description}                              │                      │
   │────────────────────▶│                              │                      │
   │                     │ raw = "{appid}|{apptransid}|{appuser}|{amount}|{apptime}|{embeddata}|{item}"
   │                     │ mac = HMAC_SHA256(key1, raw)
   │                     │ createOrder(PENDING, expiresAt=+60s)
   │                     │                              │                      │
   │                     │ POST /v2/create              │                      │
   │                     │ {app_id, app_trans_id, mac, callback_url, embed_data, ...}
   │                     │─────────────────────────────▶│                      │
   │                     │   {order_url, zp_trans_token}│                      │
   │                     │◀─────────────────────────────│                      │
   │ {orderId, orderUrl, expiresAt}                     │                      │
   │◀────────────────────│                              │                      │
   │                                                                           │
   │ Linking.openURL(orderUrl) ───────────────────────────────────────────────▶│
   │                                                                           │ user pays
   │                                                    │◀─────────────────────│
   │                     │                              │ tx success
   │                     │ POST /zalopay/callback       │
   │                     │ {data: "{...}", mac, type}   │
   │                     │◀─────────────────────────────│
   │                     │ expected = HMAC_SHA256(key2, data)
   │                     │   expected!=mac → return_code=-1, mac_invalid
   │                     │   type==1 → settle(PAID)
   │                     │   else → settle(FAILED, GATEWAY_DECLINED)
   │                                                                           │
   │ GET /orders/:id (every 3s)                                                │
   │────────────────────▶│ expireIfStale()                                     │
   │ {status, reason}                                                          │
   │◀────────────────────│                                                     │
```

### Shared state machine

```
                    createOrder()
                         │
                         ▼
                    ┌─────────┐
        ┌───────────│ PENDING │───────────┐
        │           └────┬────┘           │
        │                │                │
        │ IPN/webhook    │ now>expiresAt  │ POST /cancel
        │ valid sig      │ (lazy on GET)  │
        │ amount match   │                │
        ▼                ▼                ▼
   ┌────────┐    ┌──────────────────┐   ┌─────────────┐
   │  PAID  │    │ FAILED           │   │ FAILED      │
   │        │    │ MERCHANT_TIMEOUT │   │ USER_CANCEL │
   └────────┘    └──────────────────┘   └─────────────┘
                          ▲
   ┌──────────────────────┤
   │                      │
   IPN: resultCode!=0     amount mismatch
   FAILED                 FAILED
   GATEWAY_DECLINED       AMOUNT_MISMATCH

   bad sig
   FAILED
   SIGNATURE_INVALID
```

`settle()` refuses any write when status is not PENDING - terminal states are sticky - replayed IPN is safe.

### Timing

| t | Event |
|---|---|
| 0s | `createOrder` → PENDING, `expiresAt = 60s` |
| 0-60s | App polls every 3s, server returns PENDING |
| <60s, IPN arrives | settle → PAID (or FAILED w/ reason) |
| 60s+, no IPN | Next GET → `expireIfStale` → FAILED + MERCHANT_TIMEOUT |
| Any time during PENDING | User taps Cancel → `/orders/:id/cancel` → FAILED + USER_CANCEL |

## Project layout

```
app/                    Expo Router screens
  _layout.tsx           stack
  index.tsx             amount + method picker
  vietqr.tsx            QR render + bank selector
  pay/[method].tsx      momo/zalopay create + deeplink
  result.tsx            poll /orders/:id
src/
  state/orderStore.ts   Zustand store
  api/client.ts         axios wrap
  payments/
    vietqr.ts           EMVCo TLV + CRC16-CCITT
    momo.ts             createOrder + Linking.openURL
    zalopay.ts          createOrder + Linking.openURL
server/
  index.ts              express bootstrap
  routes/
    momo.ts             /create, /ipn (HMAC SHA256, idempotent settle)
    zalopay.ts          /create, /callback (MAC SHA256, idempotent settle)
    vietqr.ts           /create, /webhook (bank reconciliation stub)
    orders.ts           in-memory store, TTL, lazy expiry, settle helper
  __tests__/
    timeout.test.ts     node:test + supertest, 13 cases
  utils/sign.ts         HMAC + raw string helpers
```

## Sandbox setup

### Backend

```bash
npm install
npm run server      # listens on :3000
```

Required env (defaults to public sandbox creds):

```
PORT=3000
PUBLIC_URL=https://<your-ngrok>.ngrok-free.app
APP_SCHEME=vnpay://
MOMO_PARTNER_CODE=MOMOBKUN20180529
MOMO_ACCESS_KEY=klm05TvNBzhg7h7j
MOMO_SECRET_KEY=at67qH6mk8w5Y1nAyMoYKMWACiEi2bsa
ZALOPAY_APP_ID=2553
ZALOPAY_KEY1=PcY4iZIKFCIdgZvA6ueMcMHHUbRLYjPL
ZALOPAY_KEY2=kLtgPl8HHhfvMuDHPwKfgfsY4Ydm9eIz
```

IPN/callback need a public URL. Use ngrok:

```bash
ngrok http 3000
# copy https URL into PUBLIC_URL, restart server
```

### App

```bash
EXPO_PUBLIC_API_BASE=http://<your-ngrok>.ngrok-free.app npm run ios
EXPO_PUBLIC_API_BASE=http://<your-ngrok>.ngrok-free.app npm run android
```

Real device required for MoMo/ZaloPay deeplink. Simulator can hit web payUrl only.

## Test wallets

| Provider | Credential | Source |
|---|---|---|
| MoMo sandbox | install MoMo TEST app, top-up via dev console | https://developers.momo.vn |
| ZaloPay sandbox | install ZaloPay sandbox APK / use sandbox account | https://docs.zalopay.vn |
| VietQR | any Vietcombank / MB Bank / etc. real bank app (read-only scan) | https://vietqr.net |

## Key technical notes

### VietQR (NAPAS 247)

- EMVCo TLV: `id(2) len(2) value(len)` recursive
- Merchant Account Information (id `38`):
  - `00` = `A000000727` (NAPAS GUID)
  - `01` = nested: `00`=BIN, `01`=account number
  - `02` = `QRIBFTTA` (transfer to account)
- Currency `53` = `704` (VND)
- CRC16-CCITT-FALSE (poly `0x1021`, init `0xFFFF`, no reflect, no xorout) over entire payload through `6304`

### MoMo signature

```
raw = "accessKey={k}&amount={a}&extraData={e}&ipnUrl={i}&orderId={o}&orderInfo={oi}&partnerCode={p}&redirectUrl={r}&requestId={rq}&requestType=captureWallet"
signature = HMAC_SHA256(secretKey, raw).hex
```

IPN signature: same scheme, different field order (see `server/routes/momo.ts`). Verify before flipping order to PAID.

### ZaloPay MAC

```
raw = "{appid}|{apptransid}|{appuser}|{amount}|{apptime}|{embeddata}|{item}"
mac = HMAC_SHA256(key1, raw).hex
```

Callback verifies with `key2` over the `data` field.

### Order lifecycle + idempotency

- `createOrder` stamps `expiresAt = now + ORDER_TTL_MS` (default 60_000ms)
- `settle(id, next, {reason, raw})` rejects writes when status is already terminal - replayed IPN / late webhook cannot double-flip a PAID order
- `GET /orders/:id` runs `expireIfStale` before returning - no background sweeper, no leaked timers
- `POST /orders/:id/cancel` → `FAILED` + `USER_CANCEL` (overrides nothing if already terminal)
- VietQR `/webhook` validates amount before settling: mismatch → `AMOUNT_MISMATCH`

## Tests

```bash
./node_modules/.bin/tsx --test server/__tests__/timeout.test.ts
```

13 cases cover: TTL stamping, lazy expiry on GET, PAID/USER_CANCEL surviving expiry, settle idempotency, VietQR webhook happy + mismatch + late path, invalid amount, unknown-order cancel, bulk sweep on GET /orders.

## Security & data encryption

POC ships sandbox-only with minimal hardening. This section documents the controls already in place plus the additional layers needed for production. The full threat model is enforced top-down: transport → auth → crypto → data at rest → defense in depth → detection.

### What the POC already enforces

| Control | Implementation |
|---|---|
| HMAC SHA256 sign + verify | `server/utils/sign.ts` (MoMo IPN, ZaloPay callback) |
| Reject bad signature | `momo.ts` returns 400, no state change |
| Idempotent state transitions | `settle()` no-ops on terminal status - replay safe |
| Amount-match guard | MoMo IPN + VietQR webhook reject partial-pay flips |
| Input validation | `/vietqr/create` rejects non-finite or non-positive amount |
| Axios timeout 10s | Bounds gateway hang |
| Order TTL 60s | Lazy expiry caps PENDING window |
| Separate keys per direction | ZaloPay: `key1` outbound, `key2` inbound |

### Transport (data in flight)

- TLS 1.3 terminated at nginx / Cloudflare / ALB; HSTS preload; no SHA1 / RC4 / 3DES
- Certificate pinning on mobile (`react-native-ssl-pinning`) to defeat MITM on rooted devices
- Pin third-party gateway hostnames (`payment.momo.vn`, `openapi.zalopay.vn`)
- IP allowlist for inbound IPN / webhook traffic (MoMo + ZaloPay publish source ranges)

### Authentication & authorization

- JWT-bound order ownership: every `GET /orders/:id` checks `order.userId === req.user.id`
- App attestation before `/create`: Play Integrity (Android) + App Attest (iOS), verified server-side
- Remove unauthenticated `GET /orders` listing, or restrict to admin role
- Rate-limit `/create` (10/min/IP, 5/min/user) to prevent quota burn

### Cryptographic hygiene

- Constant-time HMAC compare via `crypto.timingSafeEqual` (current `===` leaks via timing)
- Replay window: reject IPN where `|now - responseTime| > 5 min`
- Nonce table in Postgres keyed on `(transId)`: insert-or-conflict before processing
- Webhook signing on VietQR `/webhook` using Casso / Sepay `X-Casso-Signature` HMAC header
- UUID order IDs (`crypto.randomUUID()`) - drop timestamp scheme (enumerable + collidable)

### Data at rest

- Postgres + AWS RDS disk encryption (AES-256, KMS-managed CMK)
- Column-level encryption via `pgcrypto` for PII (`payer_phone_enc`, `raw_ipn_enc`)
- Encryption key from AWS Secrets Manager / HashiCorp Vault, never in code, never in logs
- Per-environment key isolation (dev / staging / prod)
- Rotate MoMo `secretKey` + ZaloPay `key1`/`key2` quarterly; rotate on any incident

Field-level AES-256-GCM helper:

```ts
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'

const KEY = Buffer.from(process.env.FIELD_KEY!, 'hex')   // 32 bytes from KMS

export const encrypt = (plain: string): string => {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', KEY, iv)
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([iv, tag, enc]).toString('base64')
}

export const decrypt = (b64: string): string => {
  const buf = Buffer.from(b64, 'base64')
  const iv = buf.subarray(0, 12)
  const tag = buf.subarray(12, 28)
  const enc = buf.subarray(28)
  const dec = createDecipheriv('aes-256-gcm', KEY, iv)
  dec.setAuthTag(tag)
  return Buffer.concat([dec.update(enc), dec.final()]).toString('utf8')
}
```

Tag with `keyId` for rotation: store `{keyId: 'v2', ciphertext: '...'}`; re-encrypt on read.

### Mobile-side secure storage

```ts
import * as SecureStore from 'expo-secure-store'

await SecureStore.setItemAsync('jwt', token, {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
})
```

- iOS: Keychain backed by Secure Enclave when available
- Android: Keystore w/ StrongBox on Pixel / Samsung devices

### Schema with idempotent UPSERT

```sql
CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT UNIQUE NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id),
  amount BIGINT NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('momo','zalopay','vietqr')),
  status TEXT NOT NULL CHECK (status IN ('PENDING','PAID','FAILED')),
  failure_reason TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  payer_phone_enc BYTEA,
  raw_ipn_enc BYTEA
);
CREATE INDEX idx_orders_user ON orders(user_id);
CREATE INDEX idx_orders_pending_expires ON orders(expires_at) WHERE status = 'PENDING';

-- Atomic settle: 0 rows returned = replay or terminal, no-op
UPDATE orders
   SET status = 'PAID', updated_at = now()
 WHERE external_id = $1 AND status = 'PENDING'
RETURNING *;
```

### Logs

- Pino with redaction: `redact: ['signature', 'mac', 'data', 'secretKey', '*.password']`
- Encrypted log storage (CloudWatch + KMS)
- 90-day retention then purge per VN Decree 13
- Never log full IPN body, raw HMAC inputs, JWTs

### Defense in depth

| Layer | Control |
|---|---|
| Edge | Cloudflare / AWS WAF, DDoS protection, bot mitigation |
| HTTP | `helmet()` middleware sets secure headers automatically |
| App | Container runs non-root, read-only root filesystem |
| Secret | Injected at runtime via Secrets Manager, not baked into image |
| Build | SBOM + dependency audit (`npm audit`, Dependabot, Snyk) |

### Detection & response

- Structured logs to Datadog / Grafana Loki
- Alerts: IPN signature failure rate, FAILED-order spike, expired-but-PAID drift, stuck PENDING count
- Daily reconciliation job: cross-check MoMo + ZaloPay merchant dashboards vs local DB; surface drift
- Incident runbook: revoke keys, force-rotate secrets, freeze new orders
- Annual pen test; bug bounty if user-facing

### Threat model summary

| Threat | POC Defense | Production Defense |
|---|---|---|
| Network MITM | none (HTTP) | TLS 1.3 + cert pinning + HSTS |
| Replay valid IPN | partial (idempotent settle) | + nonce table + timestamp window |
| Forged IPN | HMAC verify | + IP allowlist + constant-time compare |
| OrderId enumeration | none | UUID + auth-gated reads |
| Compromised device | server-authoritative amount | + App Check / Play Integrity |
| Compromised backend | none | KMS, audit log, key rotation, IAM least-privilege |
| Double-spend | idempotent settle | + unique constraint on `(external_id)` |
| Insider data access | none | RBAC + column-level encryption + audit |

### VN compliance

| Regulation | Implication |
|---|---|
| Decree 13/2023 (data privacy) | User consent, DSR endpoints, data residency in VN or DPA filing, 72h breach notification to MPS |
| Decree 101/2012 + 80/2016 (payment intermediaries) | NPP license or partnership with licensed PSP (MoMo / ZaloPay are licensed → relay pattern OK) |
| Circular 09/2020 (online payment security) | KYC, transaction log retention 5+ years, fraud monitoring |
| PCI-DSS | SAQ-A scope only (wallets hold PAN, backend never sees card data) |

### Hardening order if productionizing

1. Move secrets to KMS / Vault, rotate sandbox → live
2. Postgres + idempotency UPSERT keyed on `external_id`
3. TLS everywhere + mobile cert pinning
4. UUID order IDs + JWT auth on order-read endpoints
5. Constant-time HMAC compare
6. Casso / Sepay signature verify on `/vietqr/webhook`
7. Rate-limit `/create`, IP allowlist on IPN routes
8. Replay-window + nonce table
9. Query-transaction polling fallback for stuck PENDING
10. Refund + dispute flows
11. App attestation (Play Integrity / App Attest)
12. Observability: structured logs, IPN delivery dashboard, reconciliation alerts

## Production checklist (out of scope for POC)

- [ ] Real merchant onboarding (MoMo Business, ZaloPay Merchant)
- [ ] Replace in-memory orders with Postgres + idempotency keys
- [ ] IPN/callback signature verify + replay protection (timestamp + nonce)
- [ ] Refund + query transaction status APIs
- [ ] Universal Links / App Links for return flow
- [ ] PCI-DSS / VN cybersecurity compliance review

## License

MIT

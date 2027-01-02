import { createPrivateKey, sign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const BASE = 'https://api.appstoreconnect.apple.com';
const CONFIG = join(homedir(), '.zhiming-asc', 'config.json');

export function config() {
  const file = existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, 'utf8')) : {};
  const out = {
    issuerId: process.env.ZHIMING_ASC_ISSUER_ID || file.issuerId || '',
    keyId: process.env.ZHIMING_ASC_KEY_ID || file.keyId || '',
    keyPath: process.env.ZHIMING_ASC_KEY_PATH || file.keyPath || join(homedir(), '.zhiming-asc', `AuthKey_${file.keyId || 'KEYID'}.p8`),
  };
  out.keyPath = out.keyPath.replace(/^~/, homedir());
  if (!out.issuerId || !out.keyId || !existsSync(out.keyPath)) {
    console.error(`Missing App Store Connect API credentials.
  1. App Store Connect → Users and Access → Integrations → App Store Connect API → Team Key
     with the "Access Manager" or "Developer" role, then download the .p8.
  2. Store it outside this repo, e.g. ~/.zhiming-asc/AuthKey_<KEYID>.p8
     Never paste the key contents into chat.
  3. Write ~/.zhiming-asc/config.json:
     { "issuerId": "<uuid>", "keyId": "<10 chars>", "keyPath": "~/.zhiming-asc/AuthKey_<KEYID>.p8" }`);
    process.exit(2);
  }
  return out;
}

export function token({ issuerId, keyId, keyPath }) {
  let raw = readFileSync(keyPath, 'utf8');
  // Apple ships a PKCS#8 PEM; base64-wrapped copies show up in CI, and SEC1 "EC PRIVATE KEY" in hand-made ones.
  if (!raw.includes('BEGIN')) raw = Buffer.from(raw, 'base64').toString('utf8');
  const now = Math.floor(Date.now() / 1000);
  const head = base64url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }));
  // Apple's docs show aud=appstoreconnect.apple.com, but that value gets 401 NOT_AUTHORIZED for this key; altool's audience works.
  const body = base64url(JSON.stringify({ iss: issuerId, iat: now, exp: now + 500, aud: 'appstoreconnect-v1' }));
  // Apple requires the JOSE raw r||s form, not the DER default for EC signatures.
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key: createPrivateKey(raw), dsaEncoding: 'ieee-p1363' });
  return `${head}.${body}.${base64url(sig)}`;
}

function base64url(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return buf.toString('base64url');
}

export async function api(jwt, path, payload, method) {
  const verb = method || (payload ? 'PATCH' : 'GET');
  const response = await fetch(`${BASE}${path}`, {
    method: verb,
    headers: { Authorization: `Bearer ${jwt}`, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const problems = (result.errors || []).map((e) => `${e.status} ${e.code}: ${e.title}`).join('; ');
    throw new Error(`${path} → HTTP ${response.status} ${problems || response.statusText}`);
  }
  return result;
}

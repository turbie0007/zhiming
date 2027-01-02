import { createPrivateKey, sign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const BASE = 'https://api.appstoreconnect.apple.com';
const BUNDLE = process.argv[2] || 'top.turbie.zhiming';
const CONFIG = join(homedir(), '.zhiming-asc', 'config.json');

function config() {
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

function token({ issuerId, keyId, keyPath }) {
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

async function api(jwt, path) {
  const response = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${jwt}` } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const problems = (payload.errors || []).map((e) => `${e.status} ${e.code}: ${e.title}`).join('; ');
    throw new Error(`${path} → HTTP ${response.status} ${problems || response.statusText}`);
  }
  return payload;
}

const pick = (attributes, keys) => keys.filter((k) => attributes[k] !== undefined && attributes[k] !== null)
  .map((k) => `${k}=${typeof attributes[k] === 'object' ? JSON.stringify(attributes[k]) : attributes[k]}`);
const BUILD_KEYS = ['version', 'processingState', 'expirationDate', 'expired', 'minOsVersion', 'usesNonExemptEncryption'];
const VERSION_KEYS = ['versionString', 'platform', 'appVersionState', 'releaseType'];

function when(attributes, key) {
  const value = Date.parse(attributes[key] || '');
  if (Number.isNaN(value)) return null;
  const mins = Math.round((Date.now() - value) / 60000);
  return mins < 120 ? `${mins} min ago` : `${Math.round(mins / 1440)} days ago`;
}

async function main() {
  const jwt = token(config());
  const apps = await api(jwt, `/v1/apps?filter[bundleId]=${encodeURIComponent(BUNDLE)}`);
  if (!apps.data?.length) throw new Error(`No App Store Connect record for bundle ${BUNDLE}`);
  const app = apps.data[0];
  console.log(`${app.attributes.name} · ${BUNDLE} · appleId ${app.id}`);

  // A Developer-role key is 403 on the filtered appStoreVersions collection, but not on this relationship route.
  const versions = await api(jwt, `/v1/apps/${app.id}/appStoreVersions?limit=10`);
  const ios = (versions.data || []).filter((item) => item.attributes.platform === 'IOS');
  if (!ios.length) console.log('\nApp Store version: none created yet');
  for (const item of ios) {
    const attached = await api(jwt, `/v1/appStoreVersions/${item.id}/build`).catch(() => ({ data: null }));
    console.log(`\nVersion ${pick(item.attributes, VERSION_KEYS).join(' ') || '(no attributes)'}` +
      `${attached.data ? ` · build attached: ${attached.data.attributes.version}` : ' · build attached: none'}`);
  }

  const builds = await api(jwt, `/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=10`);
  console.log(`\nBuilds (${builds.data.length}):`);
  for (const item of builds.data) {
    const age = when(item.attributes, 'uploadedDate');
    console.log(`  ${String(item.attributes.version).padEnd(4)} ${pick(item.attributes, BUILD_KEYS.filter((k) => k !== 'version')).join(' ')}${age ? ` · uploaded ${age}` : ''}`);
  }

  const ready = builds.data.filter((item) => item.attributes.processingState === 'VALID');
  if (!builds.data.length) console.log('\nNo builds visible to this key yet.');
  else if (ready.length) console.log(`\nReady to attach: ${ready.map((item) => item.attributes.version).join(', ')}`);
  else console.log('\nNo build finished processing yet; rerun in a few minutes.');
}

main().catch((error) => {
  console.error(`Failed: ${error.message}`);
  process.exit(1);
});

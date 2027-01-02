import { api, config, token } from './client.mjs';

const BUNDLE = process.argv[2] || 'top.turbie.zhiming';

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

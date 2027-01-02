import { api, config, token } from './client.mjs';

const BUNDLE = 'top.turbie.zhiming';
const EDITABLE = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'ACCEPTING'];

async function main() {
  const argv = process.argv.slice(2);
  const apply = argv.includes('--apply');
  const wanted = argv.find((arg) => /^\d+$/.test(arg));
  const jwt = token(config());

  const app = (await api(jwt, `/v1/apps?filter[bundleId]=${BUNDLE}`)).data[0];
  if (!app) throw new Error(`No App Store Connect record for bundle ${BUNDLE}`);
  const versions = (await api(jwt, `/v1/apps/${app.id}/appStoreVersions?limit=10`)).data
    .filter((item) => item.attributes.platform === 'IOS');
  const version = versions.find((item) => EDITABLE.includes(item.attributes.appVersionState));
  if (!version) throw new Error(`No submittable iOS version; found ${versions.map((v) => `${v.attributes.versionString}/${v.attributes.appVersionState}`).join(' ') || 'none'}`);

  const builds = (await api(jwt, `/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=10`)).data;
  const ready = builds.filter((item) => item.attributes.processingState === 'VALID');
  const build = wanted ? ready.find((item) => item.attributes.version === wanted) : ready[0];
  if (!build) throw new Error(`No VALID build ${wanted ? `number ${wanted}` : 'yet'}; visible: ${builds.map((b) => `${b.attributes.version}/${b.attributes.processingState}`).join(' ') || 'none'}`);

  const current = version.relationships.build.data?.id;
  console.log(`App Store version ${version.attributes.versionString} (${version.id}) · state ${version.attributes.appVersionState}`);
  console.log(`current build: ${builds.find((b) => b.id === current)?.attributes.version ?? 'none'} → target build ${build.attributes.version} (${build.id})`);
  if (current === build.id) { console.log('Already attached; nothing to do.'); return; }
  if (!apply) { console.log('Dry run: pass --apply to attach.'); return; }

  await api(jwt, `/v1/appStoreVersions/${version.id}/relationships/build`, { data: { type: 'builds', id: build.id } });
  const [attached, refreshed] = await Promise.all([
    api(jwt, `/v1/appStoreVersions/${version.id}/build`),
    api(jwt, `/v1/apps/${app.id}/appStoreVersions?limit=10`),
  ]);
  const now = refreshed.data.find((item) => item.id === version.id) ?? version;
  console.log(`Attached: ${attached.data?.attributes?.version ?? '(unreadable)'} · state ${now.attributes.appVersionState}`);
}

main().catch((error) => {
  console.error(`Failed: ${error.message}`);
  process.exit(1);
});

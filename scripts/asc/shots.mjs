import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { api, config, token } from './client.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BUNDLE = 'top.turbie.zhiming';
const EDITABLE = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'ACCEPTING'];
// Apple matches an uploaded file to a spec by exact pixels, then only groups listing that spec accept a placement.
const GROUP_ORDER = ['IPHONE_DYNAMIC_ISLAND_MEDIUM_PROFILE', 'IPHONE_DYNAMIC_ISLAND_LARGE_PROFILE', 'IPHONE_FACE_ID_MEDIUM_PROFILE', 'IPAD_13_PROFILE', 'IPAD_PRO_3GEN_129_PROFILE'];

function pngInfo(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), alpha: [4, 6].includes(buf[25]) };
}

async function waitState(jwt, id, wanted) {
  for (let i = 0; i < 40; i++) {
    const image = (await api(jwt, `/v1/appAssetLibraryImages/${id}`)).data;
    if (wanted.includes(image.attributes.state)) return image;
    if (image.attributes.state === 'FAILED') throw new Error(`${id} failed: ${image.attributes.stateDetails}`);
    await new Promise((done) => setTimeout(done, 3000));
  }
  throw new Error(`${id} still processing after 120s`);
}

async function upload(jwt, libraryId, name, fileName, buf, apply) {
  if (!apply) return { skipped: true };
  const reserved = (await api(jwt, '/v1/appAssetLibraryImages', {
    data: { type: 'appAssetLibraryImages',
      attributes: { fileName, fileSize: buf.length, category: 'APP_SCREENSHOTS_AND_PREVIEWS', referenceName: name },
      relationships: { assetLibrary: { data: { type: 'appAssetLibraries', id: libraryId } } } },
  }, 'POST')).data;
  for (const op of reserved.attributes.uploadOperations || []) {
    const headers = Object.fromEntries((op.requestHeaders || []).map((h) => [h.name, h.value]));
    const part = buf.subarray(op.offset || 0, (op.offset || 0) + (op.length || buf.length));
    const res = await fetch(op.url, { method: op.method, headers, body: part });
    if (!res.ok) throw new Error(`upload ${fileName} → HTTP ${res.status}`);
  }
  await api(jwt, `/v1/appAssetLibraryImages/${reserved.id}`, {
    data: { type: 'appAssetLibraryImages', id: reserved.id, attributes: { uploaded: true } },
  });
  const image = await waitState(jwt, reserved.id, ['PREPARE_FOR_SUBMISSION', 'APPROVED']);
  return image;
}

async function main() {
  const argv = process.argv.slice(2);
  const unknown = argv.filter((arg) => arg.startsWith('-') && !['--apply', '--locale', '--device'].includes(arg));
  if (unknown.length) throw new Error('Usage: node scripts/asc/shots.mjs [--locale zh-Hant] [--device ios-iphone] [--apply]');
  const locale = argv.includes('--locale') ? argv[argv.indexOf('--locale') + 1] : 'zh-Hant';
  const only = argv.includes('--device') ? argv[argv.indexOf('--device') + 1] : '';
  const apply = argv.includes('--apply');

  const manifest = JSON.parse(readFileSync(join(root, 'store/zh-Hant/native/native-manifest.json'), 'utf8'));
  const devices = Object.entries(manifest.devices)
    .filter(([name, d]) => d.platform === 'ios' && (!only || name === only))
    .map(([name, d]) => ({ name, ...d }));
  if (!devices.length) throw new Error(`No iOS device shots for --device ${only}; have ${Object.keys(manifest.devices).join(' ')}`);

  const jwt = token(config());
  const app = (await api(jwt, `/v1/apps?filter[bundleId]=${BUNDLE}`)).data[0];
  const version = (await api(jwt, `/v1/apps/${app.id}/appStoreVersions?limit=10`)).data
    .find((item) => item.attributes.platform === 'IOS' && EDITABLE.includes(item.attributes.appVersionState));
  if (!version) throw new Error('No editable iOS version to place screenshots on');
  const localization = (await api(jwt, `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=20`)).data
    .find((item) => item.attributes.locale === locale);
  if (!localization) throw new Error(`No ${locale} localization`);
  const libraryId = (await api(jwt, `/v1/apps/${app.id}/assetLibrary`)).data.id;

  const ref = (await api(jwt, '/v1/appAssetLibraryRefData?fields%5BappAssetLibraryRefData%5D=imageSpecs,placementTypes')).data[0].attributes;
  const screenshots = ref.placementTypes.find((p) => p.placementTypeId === 'APP_SCREENSHOT');
  const specFor = ({ width, height }, alpha) => {
    const spec = (ref.imageSpecs || []).find((s) => {
      const d = s.dimensions || {};
      return d.minWidth === width && d.minHeight === height && (s.alphaAllowed || !alpha);
    });
    if (!spec) throw new Error(`no ${width}x${height} screenshot spec`);
    const group = (screenshots.specMappings || [])
      .filter((m) => (m.specs || []).includes(spec.specId))
      .map((m) => m.placementGroupId)
      .sort((a, b) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b))[0];
    if (!group) throw new Error(`spec ${spec.shortName} is not placed by APP_SCREENSHOT`);
    return { spec, group };
  };

  const placed = (await api(jwt, `/v1/appStoreVersionLocalizations/${localization.id}/placements?filter%5BplacementType%5D=APP_SCREENSHOT&include=image&fields%5BappAssetLibraryImages%5D=referenceName`)).data;
  const libraryImages = (await api(jwt, `/v1/appAssetLibraries/${libraryId}/images?limit=200`)).data;
  const taken = new Set(placed.map((p) => `${p.attributes.placementGroup}:${p.relationships?.image?.data?.id}`));
  if (libraryImages.length) console.log(`${libraryImages.length} image(s) already in the asset library`);
  console.log(`${app.attributes.name} · version ${version.attributes.versionString} · ${locale} · library ${libraryId}`);
  console.log(placed.length ? `${placed.length} screenshot placement(s) already on this locale` : 'no screenshot placements yet');
  if (only) console.log(`limited to --device ${only}`);

  const groups = {};
  for (const device of devices) {
    groups[device.name] = [];
    for (const shot of device.screenshots || []) {
      const buf = readFileSync(join(root, 'store/zh-Hant', shot.file));
      const info = pngInfo(buf);
      if (info.width !== shot.width || info.height !== shot.height) {
        throw new Error(`${shot.file} is ${info.width}x${info.height} but the manifest says ${shot.width}x${shot.height}`);
      }
      const { spec, group } = specFor(info, info.alpha);
      const name = `${device.name}:${shot.scene}`;
      const ready = ['PREPARE_FOR_SUBMISSION', 'APPROVED'];
      const reused = libraryImages.find((image) => image.attributes.referenceName === name && image.attributes.specId === spec.specId && ready.includes(image.attributes.state));
      const image = reused || await upload(jwt, libraryId, name, `${locale}-${device.name}-${shot.scene}.png`, buf, apply);
      groups[device.name].push({ group, scene: shot.scene, image, id: image?.id });
      console.log(`  ${device.name}/${shot.scene}: ${info.width}x${info.height}${info.alpha ? ' alpha' : ''} → ${group} · ${apply ? `image ${image.id} state ${image.attributes.state}` : reused ? `reuse image ${reused.id}` : 'would reserve+upload'}`);
    }
  }

  if (!apply) {
    console.log('\nDry run only — nothing was written. Re-run with --apply to upload and place.');
    return;
  }

  for (const device of devices) {
    const list = groups[device.name];
    const byGroup = new Map();
    for (const entry of list) {
      if (taken.has(`${entry.group}:${entry.id}`)) { console.log(`  ${entry.group}: already placed for ${entry.scene}`); continue; }
      const placement = (await api(jwt, '/v1/appAssetLibraryPlacements', {
        data: { type: 'appAssetLibraryPlacements',
          attributes: { placementType: 'APP_SCREENSHOT', placementGroup: entry.group },
          relationships: {
            image: { data: { type: 'appAssetLibraryImages', id: entry.id } },
            appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: localization.id } },
          } },
      }, 'POST')).data;
      byGroup.set(entry.group, [...(byGroup.get(entry.group) || []), placement.id]);
      console.log(`  placed ${entry.scene} as ${entry.group} (${placement.id}, state ${placement.attributes.state})`);
    }
    for (const [group, ids] of byGroup) {
      await api(jwt, '/v1/appAssetLibraryPlacementOrderingRequests', {
        data: { type: 'appAssetLibraryPlacementOrderingRequests', attributes: { placementGroup: group },
          relationships: {
            orderedPlacements: { data: ids.map((id) => ({ type: 'appAssetLibraryPlacements', id })) },
            appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: localization.id } },
          } },
      }, 'POST');
      console.log(`  order set for ${group}: ${ids.length} shot(s)`);
    }
  }
  const after = (await api(jwt, `/v1/appStoreVersionLocalizations/${localization.id}/placements?filter%5BplacementType%5D=APP_SCREENSHOT`)).data;
  console.log(`\nWritten. ${locale} now has ${after.length} screenshot placement(s). App Preview and the product page header are still optional/empty.`);
}

main().catch((error) => {
  console.error(`Failed: ${error.message}`);
  process.exit(1);
});

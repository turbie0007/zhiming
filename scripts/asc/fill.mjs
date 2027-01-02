import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { api, config, token } from './client.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BUNDLE = 'top.turbie.zhiming';
const EDITABLE = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'ACCEPTING'];
const LIMITS = { promotionalText: 170, keywords: 100, description: 4000, supportUrl: 255, marketingUrl: 255, copyright: 255 };
const REVIEW_LIMIT = 4000;

function guard(name, value) {
  const chars = [...value].length;
  const bytes = Buffer.byteLength(value, 'utf8');
  const limit = LIMITS[name];
  // Keywords are counted in bytes by the App Store; the rest of the fields are counted in characters.
  const used = name === 'keywords' ? bytes : chars;
  if (limit && used > limit) throw new Error(`${name} is ${used} ${name === 'keywords' ? 'bytes' : 'characters'}, limit ${limit}`);
  return `${chars} chars/${bytes} bytes`;
}

async function main() {
  const argv = process.argv.slice(2);
  const flags = ['--apply', '--locale', '--review-last', '--review-phone'];
  if (argv.some((flag) => flag.startsWith('-') && !flags.includes(flag))) {
    throw new Error('Usage: node scripts/asc/fill.mjs [--locale zh-Hant] [--review-last 姓] [--review-phone +886...] [--apply]');
  }
  const locale = argv.includes('--locale') ? argv[argv.indexOf('--locale') + 1] : 'zh-Hant';
  if (!locale || locale.startsWith('-')) throw new Error('--locale needs a value such as zh-Hant');
  const apply = argv.includes('--apply');
  const listing = JSON.parse(readFileSync(join(root, 'store/zh-Hant/listing.json'), 'utf8'));
  const site = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
  const jwt = token(config());

  const app = (await api(jwt, `/v1/apps?filter[bundleId]=${BUNDLE}`)).data[0];
  if (!app) throw new Error(`No App Store Connect record for bundle ${BUNDLE}`);
  const versions = (await api(jwt, `/v1/apps/${app.id}/appStoreVersions?limit=10`)).data
    .filter((item) => item.attributes.platform === 'IOS');
  const version = versions.find((item) => EDITABLE.includes(item.attributes.appVersionState));
  if (!version) throw new Error(`No editable iOS version; found ${versions.map((v) => `${v.attributes.versionString}/${v.attributes.appVersionState}`).join(' ') || 'none'}`);

  const localizations = (await api(jwt, `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=20`)).data;
  const target = localizations.find((item) => item.attributes.locale === locale);
  if (!target) throw new Error(`No ${locale} localization; existing: ${localizations.map((l) => l.attributes.locale).join(' ') || 'none'}`);

  const wanted = {
    promotionalText: listing.appStore.promotionalText,
    description: listing.appStore.description,
    keywords: listing.appStore.keywords,
    supportUrl: listing.pending.supportUrl,
    marketingUrl: `${site.url}/`,
  };
  const current = target.attributes;
  const changes = Object.fromEntries(Object.entries(wanted).filter(([key, value]) => (current[key] || '') !== value));

  console.log(`${app.attributes.name} · version ${version.attributes.versionString} · ${target.attributes.locale} (dry run unless --apply)\n`);
  for (const [key, value] of Object.entries(changes)) console.log(`  ${key}: ${(current[key] || 'EMPTY')} → ${guard(key, value)}`);
  if (!Object.keys(changes).length) console.log('  localization text already matches listing.json');

  const copyright = listing.pending.copyrightHolder;
  const copyrightChange = (version.attributes.copyright || '') !== copyright;
  console.log(`  copyright: ${version.attributes.copyright || 'EMPTY'} → ${guard('copyright', copyright)}`);

  const notes = listing.appStore.reviewNotes;
  if (Buffer.byteLength(notes, 'utf8') > REVIEW_LIMIT) throw new Error(`review notes exceed ${REVIEW_LIMIT} bytes`);
  // Apple requires both the surname and a '+'-prefixed phone number before it will create the record.
  const lastName = argv.includes('--review-last') ? argv[argv.indexOf('--review-last') + 1] : '';
  const phone = argv.includes('--review-phone') ? argv[argv.indexOf('--review-phone') + 1] : '';
  const existing = await api(jwt, `/v1/appStoreVersions/${version.id}/appStoreReviewDetail`).catch(() => ({ data: null }));
  const have = existing.data?.attributes || {};
  const review = {
    contactFirstName: 'Andirew',
    contactEmail: listing.pending.supportEmail,
    demoAccountRequired: false,
    notes,
    // Re-running without the flags keeps the contact already stored in App Store Connect instead of clearing it.
    ...(lastName || have.contactLastName ? { contactLastName: lastName || have.contactLastName } : {}),
    ...(phone || have.contactPhone ? { contactPhone: phone || have.contactPhone } : {}),
  };
  console.log(`  review contact: ${have.contactEmail || 'none'} → Andirew ${lastName || have.contactLastName || '(姓氏未提供)'} <${review.contactEmail}>`);
  console.log(`  review notes: ${have.notes ? `${[...have.notes].length} chars already set` : 'none'} → ${[...notes].length} chars/${Buffer.byteLength(notes, 'utf8')} bytes`);
  const shown = review.contactPhone;
  console.log(`  review phone: ${shown ? `${shown.slice(0, 3)}${'•'.repeat(Math.max(shown.length - 5, 0))}${shown.slice(-2)}` : '(未提供)'}`);

  if (!apply) {
    console.log('\nDry run only — nothing was written. Re-run with --apply to push these values.');
    if (!existing.data && !(lastName && phone)) console.log('App Review needs both --review-last <surname> and --review-phone +<country><number> before the record can be created.');
    return;
  }

  if (Object.keys(changes).length) {
    await api(jwt, `/v1/appStoreVersionLocalizations/${target.id}`, {
      data: { type: 'appStoreVersionLocalizations', id: target.id, attributes: changes },
    });
  }
  if (copyrightChange) {
    await api(jwt, `/v1/appStoreVersions/${version.id}`, {
      data: { type: 'appStoreVersions', id: version.id, attributes: { copyright } },
    });
  }
  if (existing.data) {
    await api(jwt, `/v1/appStoreReviewDetails/${existing.data.id}`, {
      data: { type: 'appStoreReviewDetails', id: existing.data.id, attributes: review },
    });
  } else if (lastName && phone) {
    await api(jwt, '/v1/appStoreReviewDetails', {
      data: { type: 'appStoreReviewDetails', attributes: review,
        relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: version.id } } } } },
      'POST',
    );
  } else {
    console.log('\nSkipped App Review: Apple needs a surname and a phone number. Re-run with --review-last <surname> --review-phone +<country><number>.');
  }

  const after = (await api(jwt, `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=20`)).data
    .find((item) => item.attributes.locale === locale);
  console.log(`\nWritten. ${locale} now has description ${[...(after.attributes.description || '')].length} chars, keywords ${(after.attributes.keywords || '').length ? 'set' : 'EMPTY'}, supportUrl ${after.attributes.supportUrl || 'EMPTY'}.`);
  console.log('Still manual in the App Store Connect web console: App Privacy publish and Add for Review — Apple exposes no API for either (categories, age rating and privacy URLs go through scripts/asc/setup.mjs).');
}

main().catch((error) => {
  console.error(`Failed: ${error.message}`);
  process.exit(1);
});

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { api, config, token } from './client.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BUNDLE = 'top.turbie.zhiming';
const SECONDARY_CATEGORY = 'EDUCATION';
// Apple splits the questionnaire into booleans and three-level enums, and a PATCH must carry every item at once.
const AGE_BOOLS = [
  'advertising', 'datingAndRelationships', 'gambling', 'healthOrWellnessTopics', 'lootBox',
  'messagingAndChat', 'parentalControls', 'ageAssurance', 'sharedLocation', 'socialMedia',
  'socialMediaAgeRestricted', 'unrestrictedWebAccess', 'userGeneratedContent',
];
const AGE_ENUMS = [
  'alcoholTobaccoOrDrugUseOrReferences', 'contests', 'gamblingSimulated', 'gunsOrOtherWeapons',
  'medicalOrTreatmentInformation', 'profanityOrCrudeHumor', 'sexualContentGraphicAndNudity',
  'sexualContentOrNudity', 'horrorOrFearThemes', 'matureOrSuggestiveThemes', 'violenceCartoonOrFantasy',
  'violenceRealistic', 'violenceRealisticProlongedGraphicOrSadistic',
];
const AGE_KEYS = [...AGE_BOOLS, ...AGE_ENUMS];
const ageAnswers = () => ({
  ...Object.fromEntries(AGE_BOOLS.map((key) => [key, false])),
  ...Object.fromEntries(AGE_ENUMS.map((key) => [key, 'NONE'])),
});

async function main() {
  const argv = process.argv.slice(2);
  if (argv.some((arg) => arg.startsWith('-') && !['--apply', '--secondary'].includes(arg))) throw new Error('Usage: node scripts/asc/setup.mjs [--secondary EDUCATION] [--apply]');
  const apply = argv.includes('--apply');
  const secondaryWanted = argv.includes('--secondary') ? argv[argv.indexOf('--secondary') + 1] : SECONDARY_CATEGORY;
  const jwt = token(config());

  const app = (await api(jwt, `/v1/apps?filter[bundleId]=${BUNDLE}`)).data[0];
  if (!app) throw new Error(`No App Store Connect record for bundle ${BUNDLE}`);
  const info = (await api(jwt, `/v1/apps/${app.id}/appInfos`)).data[0];
  if (!info) throw new Error('No appInfo record');
  const attrs = (await api(jwt, `/v1/apps/${app.id}`)).data.attributes;
  const primary = await api(jwt, `/v1/appInfos/${info.id}/primaryCategory`).catch(() => ({ data: null }));
  const secondary = await api(jwt, `/v1/appInfos/${info.id}/secondaryCategory`).catch(() => ({ data: null }));
  const declaration = await api(jwt, `/v1/appInfos/${info.id}/ageRatingDeclaration`).catch(() => ({ data: null }));

  const label = (resource) => resource?.data?.attributes?.name ?? resource?.data?.id ?? 'EMPTY';
  console.log(`${attrs.name} · ${attrs.primaryLocale} · content rights ${attrs.contentRightsDeclaration}`);
  console.log(`  primary category: ${label(primary)}`);
  console.log(`  secondary category: ${label(secondary)}${label(secondary) === secondaryWanted ? ' (as wanted)' : ` → ${secondaryWanted}`}`);
  if (!declaration.data) throw new Error('No ageRatingDeclaration resource to answer');
  const listing = JSON.parse(readFileSync(join(root, 'store/zh-Hant/listing.json'), 'utf8'));
  const privacyUrl = listing.pending.privacyPolicyUrl;
  if (!privacyUrl) throw new Error('listing.json has no pending.privacyPolicyUrl');
  const infoLocs = (await api(jwt, `/v1/appInfos/${info.id}/appInfoLocalizations?limit=10`)).data;
  const needsPrivacy = infoLocs.filter((l) => (l.attributes.privacyPolicyUrl || '') !== privacyUrl);
  console.log(`  privacy policy url: ${infoLocs.map((l) => `${l.attributes.locale}=${l.attributes.privacyPolicyUrl || 'EMPTY'}`).join(' ')} → ${privacyUrl} (${needsPrivacy.length} to write)`);
  const answers = declaration.data.attributes;
  const unanswered = AGE_KEYS.filter((key) => answers[key] === null || answers[key] === undefined);
  const truthy = AGE_KEYS.filter((key) => answers[key] === true || (typeof answers[key] === 'string' && answers[key] !== 'NONE'));
  console.log(`  age rating: ${AGE_KEYS.length - unanswered.length}/${AGE_KEYS.length} answered, ${truthy.length} non-"no" (${truthy.join(', ') || 'none'}), kidsAgeBand ${answers.kidsAgeBand ?? 'unset'}`);

  if (!apply) {
    console.log('\nDry run only — nothing was written. Re-run with --apply to set the secondary category and answer any unanswered age rating item with "no".');
    return;
  }

  if (label(secondary) !== secondaryWanted) {
    // The secondaryCategory relationship endpoint answers 403; categories are written through the appInfo resource itself.
    await api(jwt, `/v1/appInfos/${info.id}`, {
      data: { type: 'appInfos', id: info.id, relationships: { secondaryCategory: { data: { type: 'appCategories', id: secondaryWanted } } } },
    });
    console.log(`  secondary category set to ${secondaryWanted}`);
  }
  if (unanswered.length || truthy.length) {
    await api(jwt, `/v1/ageRatingDeclarations/${declaration.data.id}`, {
      data: { type: 'ageRatingDeclarations', id: declaration.data.id, attributes: ageAnswers() },
    });
    console.log(`  age questionnaire answered "no" for ${AGE_KEYS.length} items`);
  }

  for (const loc of needsPrivacy) {
    await api(jwt, `/v1/appInfoLocalizations/${loc.id}`, {
      data: { type: 'appInfoLocalizations', id: loc.id, attributes: { privacyPolicyUrl: privacyUrl } },
    });
    console.log(`  privacy policy url set for ${loc.attributes.locale}`);
  }

  const after = (await api(jwt, `/v1/appInfos/${info.id}/ageRatingDeclaration`)).data.attributes;
  const left = AGE_KEYS.filter((key) => after[key] === null || after[key] === undefined);
  const sec = (await api(jwt, `/v1/appInfos/${info.id}/secondaryCategory`)).data;
  console.log(`\nWritten. secondary ${sec?.attributes?.name ?? sec?.id ?? 'STILL EMPTY'} · age questions unanswered ${left.length || 'none'} · reload App Information in the web console to read the computed rating.`);
}

main().catch((error) => {
  console.error(`Failed: ${error.message}`);
  process.exit(1);
});

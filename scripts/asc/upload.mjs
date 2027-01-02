import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { config } from './client.mjs';

const ARCHIVES = join(homedir(), 'Library', 'Developer', 'Xcode', 'Archives');

function newestArchive() {
  if (!existsSync(ARCHIVES)) throw new Error(`No Xcode archives directory at ${ARCHIVES}`);
  const found = [];
  for (const day of readdirSync(ARCHIVES)) {
    const dayDir = join(ARCHIVES, day);
    if (!statSync(dayDir).isDirectory()) continue;
    for (const name of readdirSync(dayDir)) {
      if (!name.endsWith('.xcarchive')) continue;
      const path = join(ARCHIVES, day, name);
      found.push([statSync(path).mtimeMs, path]);
    }
  }
  if (!found.length) throw new Error(`No .xcarchive under ${ARCHIVES}; run npm run release:ios first.`);
  return found.sort((a, b) => b[0] - a[0])[0][1];
}

function identity(archive) {
  const plist = join(archive, 'Info.plist');
  const read = (key) => {
    const result = spawnSync('plutil', ['-extract', `ApplicationProperties.${key}`, 'raw', '-o', '-', plist], { encoding: 'utf8' });
    return result.status === 0 ? result.stdout.trim() : '';
  };
  const props = { id: read('CFBundleIdentifier'), short: read('CFBundleShortVersionString'), build: read('CFBundleVersion'), team: read('Team') };
  if (!props.build) throw new Error(`${archive} has no ApplicationProperties.CFBundleVersion; is it a real archive?`);
  return props;
}

async function main() {
  const argv = process.argv.slice(2);
  const flags = argv.filter((arg) => arg.startsWith('-'));
  const positional = argv.filter((arg) => !arg.startsWith('-'));
  if (flags.some((flag) => flag !== '--dry-run') || positional.length > 1) {
    throw new Error('Usage: node scripts/asc/upload.mjs [archive.xcarchive] [--dry-run]');
  }
  const archive = positional[0] ? resolve(positional[0].replace(/^~/, homedir())) : newestArchive();
  const props = identity(archive);
  const credentials = config();
  const team = props.team || process.env.ZHIMING_APPLE_TEAM_ID;
  if (!team) throw new Error('Set ZHIMING_APPLE_TEAM_ID; this archive records no team.');

  console.log(`Upload ${props.id} ${props.short} (build ${props.build})`);
  console.log(`  archive: ${archive}`);
  console.log(`  key: ${credentials.keyId} · team ${team}`);
  console.log('This re-signs for App Store and sends it to App Store Connect; processing then takes a few minutes.');
  if (flags.includes('--dry-run')) {
    console.log('Dry run: nothing was uploaded.');
    return;
  }

  const dir = mkdtempSync(join(tmpdir(), 'zhiming-asc-upload-'));
  const options = join(dir, 'exportOptions.plist');
  writeFileSync(options, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>method</key><string>app-store-connect</string>
	<key>destination</key><string>upload</string>
	<key>teamID</key><string>${team}</string>
	<key>signingStyle</key><string>automatic</string>
	<key>uploadSymbols</key><true/>
</dict>
</plist>
`);

  const result = spawnSync('xcodebuild', [
    '-exportArchive', '-archivePath', archive, '-exportPath', join(dir, 'out'), '-exportOptionsPlist', options,
    '-allowProvisioningUpdates',
    '-authenticationKeyPath', credentials.keyPath,
    '-authenticationKeyID', credentials.keyId,
    '-authenticationKeyIssuerID', credentials.issuerId,
  ], { stdio: 'inherit' });
  rmSync(dir, { recursive: true, force: true });

  if (result.status !== 0) throw new Error(`xcodebuild exited ${result.status}; no upload was confirmed.`);
  spawnSync(process.execPath, [join(import.meta.dirname, 'status.mjs')], { stdio: 'inherit' });
}

main().catch((error) => {
  console.error(`Failed: ${error.message}`);
  process.exit(1);
});

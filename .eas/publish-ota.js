/**
 * Publishes this commit as an over-the-air update, by hand.
 * Usage (from the project folder): node .eas/publish-ota.js <ios|android> <group expected live> [--dry-run]
 * The settings come from eas.json, and .eas/check-ota.js must pass before anything is published.
 */
const {execSync} = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const [, , platform, expected, dry] = process.argv;
const root = path.join(__dirname, '..');
const env = {...process.env, ...require('../eas.json').build.production.env};
const out = 'dist-ota';
const run = (cmd, opts = {}) => execSync(cmd, {cwd: root, env, stdio: 'inherit', ...opts});
const step = t => console.log('\n=== ' + t);

try {
  if (!['ios', 'android'].includes(platform) || !expected) throw new Error('usage: publish-ota.js <ios|android> <group>');
  const channelFile = path.join(os.tmpdir(), `pi-channel-${platform}.json`);
  if (dry !== '--dry-run') {
    step('Expo account and live update');
    run('npx --yes eas-cli@latest whoami');
    fs.writeFileSync(
      channelFile,
      run('npx --yes eas-cli@latest channel:view production --json --non-interactive', {
        stdio: ['ignore', 'pipe', 'inherit'],
        maxBuffer: 1e8,
      }),
    );
  }
  step('Building the ' + platform + ' bundle (a few minutes)');
  fs.rmSync(path.join(root, out), {recursive: true, force: true});
  run(`npx expo export --platform ${platform} --clear --output-dir ${out}`);
  step('Checking');
  run(`node .eas/check-ota.js "${channelFile}" ${out} ${platform} ${expected}`);
  if (dry === '--dry-run') return;
  step('Publishing');
  run(
    `npx --yes eas-cli@latest update --channel production --platform ${platform} --input-dir ${out} --skip-bundler --non-interactive --message "Website address field; virtual tour tap for full screen"`,
  );
  console.log(`\n*** ${platform}: PUBLISHED ***`);
} catch (e) {
  console.error(`\n*** ${platform}: NOT PUBLISHED *** ${e.message}`);
  process.exitCode = 1;
} finally {
  fs.rmSync(path.join(root, out), {recursive: true, force: true});
}

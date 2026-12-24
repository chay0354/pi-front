/**
 * Builds the app for phone browsers, into the website.
 *
 *   node scripts/build-phone-web.js <path to pi-web>
 *
 * The site (pi-web) sends phones to /m/, which is this build of the app itself.
 * Uses the public settings of the production build in eas.json.
 */
const {execFileSync} = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const site = process.argv[2];
if (!site || !fs.existsSync(path.join(site, 'vite.config.js'))) {
  console.error('Usage: node scripts/build-phone-web.js <path to pi-web>');
  process.exit(1);
}

const {env} = require('../eas.json').build.production;
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pi-phone-web-'));
execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', out], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: {...process.env, ...env, PI_WEB_BASE_URL: '/m'},
});

const target = path.join(site, 'public', 'm');
fs.rmSync(target, {recursive: true, force: true});
fs.mkdirSync(target, {recursive: true});
// `public/` is full of old loose pictures the app no longer reads; skip them.
for (const name of ['index.html', 'favicon.ico', '_expo', 'assets']) {
  const from = path.join(out, name);
  if (fs.existsSync(from)) fs.cpSync(from, path.join(target, name), {recursive: true});
}
// Google font packages drag in every weight; keep the ones utils/fonts.js loads.
const usedFonts = fs.readFileSync(path.join(root, 'utils/fonts.js'), 'utf8');
const googleFonts = path.join(target, 'assets/node_modules/@expo-google-fonts');
for (const family of fs.existsSync(googleFonts) ? fs.readdirSync(googleFonts) : []) {
  const familyDir = path.join(googleFonts, family);
  for (const weight of fs.readdirSync(familyDir)) {
    const files = fs.readdirSync(path.join(familyDir, weight));
    if (!files.some(file => usedFonts.includes(file.split('.')[0]))) {
      fs.rmSync(path.join(familyDir, weight), {recursive: true});
    }
  }
}
fs.copyFileSync(path.join(root, 'assets/icon.png'), path.join(target, 'icon.png'));
fs.rmSync(out, {recursive: true, force: true});
// Git and Vercel both skip folders called node_modules, wherever they are.
const bundles = path.join(target, '_expo/static/js/web');
for (const name of fs.readdirSync(bundles)) {
  const file = path.join(bundles, name);
  const code = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(
    file,
    code.replace(/["']\/m\/assets\/[^"']*["']/g, url =>
      url.replaceAll('node_modules', 'packages'),
    ),
  );
}
const renameModules = dir => {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (!entry.isDirectory()) continue;
    let full = path.join(dir, entry.name);
    if (entry.name === 'node_modules') {
      fs.renameSync(full, path.join(dir, 'packages'));
      full = path.join(dir, 'packages');
    }
    renameModules(full);
  }
};
renameModules(path.join(target, 'assets'));
console.log(`Phone website written to ${target}`);

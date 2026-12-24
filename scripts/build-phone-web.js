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

// The app's pictures are sized for an installed app (11 MB before Home shows).
// Same pictures, same pixels up to a phone's widest screen, a tenth of the weight.
const tools = path.join(os.tmpdir(), 'pi-phone-web-tools');
if (!fs.existsSync(path.join(tools, 'node_modules/sharp'))) {
  fs.mkdirSync(tools, {recursive: true});
  execFileSync('npm', ['install', '--no-save', '--prefix', tools, 'sharp@0.34.4'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
}
const sharp = require(path.join(tools, 'node_modules/sharp'));
const filesIn = dir =>
  fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesIn(full) : [full];
  });
/** Metro names end in `.<hash>.<ext>`; the hash is enough to find them in the bundle. */
const shrinkPictures = async () => {
  const converted = [];
  const pictures = filesIn(path.join(target, 'assets')).filter(
    file => /\.[0-9a-f]{32}\.(png|jpe?g)$/.test(file) && fs.statSync(file).size > 20000,
  );
  await Promise.all(
    pictures.map(async file => {
      const small = await sharp(file)
        .resize({width: 1290, withoutEnlargement: true})
        .webp({quality: 88, alphaQuality: 95})
        .toBuffer();
      if (small.length > fs.statSync(file).size * 0.8) return;
      fs.writeFileSync(file.replace(/\.\w+$/, '.webp'), small);
      fs.rmSync(file);
      converted.push(file.match(/[0-9a-f]{32}\.\w+$/)[0]);
    }),
  );
  return converted;
};

const bundles = path.join(target, '_expo/static/js/web');
/** Rewrites every asset address in the JS bundles. */
const rewriteUrls = change => {
  for (const name of fs.readdirSync(bundles)) {
    const file = path.join(bundles, name);
    const code = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, code.replace(/["']\/m\/assets\/[^"']*["']/g, change));
  }
};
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

/** The page shows the splash picture at once, before the app's code arrives. */
const prepareIndex = () => {
  const file = path.join(target, 'index.html');
  const splash = fs
    .readdirSync(path.join(target, 'assets/assets'))
    .find(name => name.startsWith('SplashScreen.'));
  let html = fs.readFileSync(file, 'utf8');
  if (!splash || !html.includes('<div id="root"></div>')) {
    throw new Error('index.html or the splash picture changed; update prepareIndex');
  }
  html = html
    .replace(
      '<div id="root"></div>',
      `<div id="root"><img id="boot" alt="" src="/m/assets/assets/${splash}" /></div>`,
    )
    // A tab left open across an update can ask for code that is gone: reload once.
    .replace(/(<script src="\/m\/_expo[^>]*?) defer>/g, '$1 defer onerror="piReload()">');
  if (!html.includes('piReload()">')) throw new Error('App script tag not found');
  fs.writeFileSync(file, html);
};

(async () => {
  const converted = new Set(await shrinkPictures());
  rewriteUrls(url =>
    url
      // Git and Vercel both skip folders called node_modules, wherever they are.
      .replaceAll('node_modules', 'packages')
      .replace(/([0-9a-f]{32}\.\w+)(["'])$/, (all, name, quote) =>
        converted.has(name) ? name.replace(/\.\w+$/, '.webp') + quote : all,
      ),
  );
  renameModules(path.join(target, 'assets'));
  prepareIndex();
  console.log(`Phone website written to ${target}`);
})().catch(error => {
  console.error(error);
  process.exit(1);
});

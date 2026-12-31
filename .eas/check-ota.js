/**
 * Runs before an over-the-air update is published. Stops the job when something
 * newer is already live, or when the bundle lacks a setting or a change.
 * Usage: node .eas/check-ota.js <channel.json> <bundle dir> <ios|android> <group expected live>
 */
const fs = require('fs');
const path = require('path');
const [, , channelFile, dir, platform, expected] = process.argv;
const fail = m => {
  console.error('STOP: ' + m);
  process.exit(1);
};

const updates = [];
(function walk(v) {
  if (!v || typeof v !== 'object') return;
  if (v.group && v.platform && v.createdAt) updates.push(v);
  Object.values(v).forEach(walk);
})(JSON.parse(fs.readFileSync(channelFile, 'utf8').replace(/^[^{[]*/, '')));
const newest = updates
  .filter(u => u.platform === platform && (u.runtime?.version ?? u.runtimeVersion ?? '1.0.12') === '1.0.12')
  .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
if (!newest) fail('could not read the live update');
if (newest.group !== expected) fail(`live update is ${newest.group}, expected ${expected}`);

const bundles = fs
  .readdirSync(dir, {recursive: true})
  .filter(f => /\.(hbc|js)$/.test(f))
  .map(f => fs.readFileSync(path.join(dir, f)));
if (!bundles.length) fail('no bundle');
const has = s => bundles.some(b => b.includes(s) || b.includes(Buffer.from(s, 'utf16le')));
const env = [
  'EXPO_PUBLIC_API_URL',
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID',
  'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID',
  'EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID',
  'EXPO_PUBLIC_SENTRY_DSN',
];
for (const k of env) {
  if (!process.env[k]) fail(k + ' is not set');
  if (!has(process.env[k])) fail(k + ' is missing from the bundle');
}
for (const s of ['לחצו למסך מלא', 'EHcRs9fQVvaD4DgswQGbsY02KaMa00NZZl6rf3VqNCEYw']) if (!has(s)) fail('missing: ' + s);
for (const s of ['סובבו את הטלפון למסך מלא', 'k01xeUHgdLnJ23zK02NP9LYh4PU6jLEHd3xGjkROkyEzM']) if (has(s)) fail('old text: ' + s);
console.log('OK', platform, newest.group);

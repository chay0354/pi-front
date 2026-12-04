/**
 * Regenerate the terms of use for the app and the website from
 * assets/legal/terms-of-use-body.txt and assets/legal/terms-of-use-headings.json
 * (the lines shown in bold). Run from pi-front: node scripts/regen-terms-of-use.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const body = fs.readFileSync(path.join(root, 'assets', 'legal', 'terms-of-use-body.txt'), 'utf8');
const headings = JSON.parse(fs.readFileSync(path.join(root, 'assets', 'legal', 'terms-of-use-headings.json'), 'utf8'));

const lines = new Set(body.split(/\r?\n/).map(line => line.trim()));
for (const heading of headings) {
  if (!lines.has(heading)) throw new Error(`Heading is not a line of the terms: ${heading}`);
}

const out = `/** Hebrew terms of use (Pi 2701). Shared word for word by the app and the website. */
export const TERMS_OF_USE_HEBREW = ${JSON.stringify(body)};

/** Lines of TERMS_OF_USE_HEBREW shown as bold headings. */
export const TERMS_OF_USE_HEADINGS = ${JSON.stringify(headings, null, 2)};
`;
for (const rel of ['screens/termsOfUseContent.js', 'pi-web/src/account/termsOfUseContent.js']) {
  fs.writeFileSync(path.join(root, rel), out, 'utf8');
  console.log('Wrote', rel, `(${body.length} chars, ${headings.length} headings)`);
}

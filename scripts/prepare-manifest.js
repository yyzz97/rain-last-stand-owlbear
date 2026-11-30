import { readFile, writeFile } from 'node:fs/promises';
const file = new URL('../dist/manifest.json', import.meta.url);
const manifest = JSON.parse(await readFile(file, 'utf8'));
const base = process.env.HOSTED_BASE_URL;
if (base) {
  manifest.icon = new URL('icon.svg', base).href;
  manifest.action.icon = manifest.icon;
  manifest.background_url = new URL('index.html', base).href;
  manifest.action.popover = new URL('panel.html', base).href;
} else {
  manifest.icon = './icon.svg';
  manifest.action.icon = manifest.icon;
  manifest.background_url = './index.html';
  manifest.action.popover = './panel.html';
}
await writeFile(file, `${JSON.stringify(manifest, null, 2)}\n`);

import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = new URL('../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('public/manifest.json', root), 'utf8'));
if (!manifest.action || typeof manifest.action.popover !== 'string') throw new Error('Manifest action popover missing');
if (manifest.tool) throw new Error('Unexpected right-toolbar tool manifest entry');
const sourceDir = new URL('src/', root);
for (const file of await readdir(sourceDir)) {
  if (!file.endsWith('.js')) continue;
  const result = spawnSync(process.execPath, ['--check', fileURLToPath(new URL(`src/${file}`, root))], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
for (const file of ['rain-theme.mp3', 'guanyu-song.mp3']) {
  if (!(await readFile(new URL(file, sourceDir))).byteLength) throw new Error(`Audio asset missing or empty: ${file}`);
}
console.log('manifest and JavaScript syntax OK');

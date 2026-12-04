import { cp, mkdir, access } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = process.cwd();
const source = resolve(root, 'node_modules/@ffmpeg/core/dist/umd');
const target = resolve(root, 'public/vendor/ffmpeg');
await mkdir(target, { recursive: true });
for (const file of ['ffmpeg-core.js', 'ffmpeg-core.wasm']) {
  const from = resolve(source, file);
  await access(from);
  await cp(from, resolve(target, file));
  console.log(`Bundled ${file}`);
}

// Renders every app/web icon file from scripts/brand/mark.mjs (docs/20 §1.9).
// Run from the repo root: node scripts/brand/render-icons.mjs
// sharp is not a direct dependency; it is borrowed from Next in apps/web.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { CREAM, INK, layerSvg, squareSvg, tileSvg } from './mark.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// sharp is an optional dependency of next, so resolve it from next's own folder.
const fromWeb = createRequire(path.join(root, 'apps/web/package.json'));
const sharp = createRequire(fromWeb.resolve('next/package.json'))('sharp');
const out = (p) => path.join(root, p);

async function png(svg, size, file, { flatten = false } = {}) {
  let img = sharp(Buffer.from(svg), { density: 72 * (size / 108) * 4 }).resize(size, size);
  if (flatten) img = img.flatten({ background: INK }).removeAlpha();
  await img.png({ compressionLevel: 9 }).toFile(out(file));
  console.log('wrote', file);
}

await png(squareSvg(), 1024, 'apps/mobile/assets/icon.png', { flatten: true });
await png(layerSvg(CREAM), 1024, 'apps/mobile/assets/adaptive-icon.png');
await png(layerSvg('#FFFFFF'), 1024, 'apps/mobile/assets/monochrome-icon.png');
await png(tileSvg(), 1024, 'apps/mobile/assets/splash-icon.png');
await png(squareSvg(), 180, 'apps/web/app/apple-icon.png', { flatten: true });
writeFileSync(out('apps/web/app/icon.svg'), tileSvg() + '\n');
console.log('wrote apps/web/app/icon.svg');

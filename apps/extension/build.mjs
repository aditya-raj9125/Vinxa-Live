import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import dotenv from 'dotenv';
import * as esbuild from 'esbuild';
import JSZip from 'jszip';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = __dirname;
const distDir = join(rootDir, 'dist');
const publicDir = join(rootDir, 'public');

dotenv.config({ path: join(rootDir, '.env') });

const webOrigin = (process.env.VINXA_WEB_ORIGIN || 'http://localhost:3000').replace(/\/+$/, '');
const apiBase = (process.env.VINXA_API_BASE || webOrigin).replace(/\/+$/, '');
const supabaseUrl = process.env.VINXA_SUPABASE_URL || '';
const supabaseAnonKey = process.env.VINXA_SUPABASE_ANON_KEY || '';
const extensionKey = (process.env.VINXA_EXTENSION_KEY || '').trim();

const watchMode = process.argv.includes('--watch');

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function makeIconPng(size, recordingDot) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const radius = size * 0.44;
  const dotCx = size * 0.74;
  const dotCy = size * 0.26;
  const dotR = size * 0.2;

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x += 1) {
      const px = rowStart + 1 + x * 4;
      const dist = Math.hypot(x - cx, y - cy);
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      if (dist <= radius) {
        r = 99;
        g = 102;
        b = 241;
        a = 255;

        const nx = (x - cx) / radius;
        const ny = (y - cy) / radius;
        const onV =
          ny > -0.45 &&
          ny < 0.48 &&
          Math.abs(Math.abs(nx) - (0.45 - ny) * 0.55) < 0.16;
        if (onV) {
          r = 255;
          g = 255;
          b = 255;
        }
      }

      if (recordingDot) {
        const dotDist = Math.hypot(x - dotCx, y - dotCy);
        if (dotDist <= dotR) {
          r = 239;
          g = 68;
          b = 68;
          a = 255;
        }
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function writeIcons(outDir) {
  const iconsDir = join(outDir, 'icons');
  mkdirSync(iconsDir, { recursive: true });
  for (const size of [16, 32, 48, 128]) {
    writeFileSync(join(iconsDir, `${size}.png`), makeIconPng(size, false));
    writeFileSync(join(iconsDir, `rec-${size}.png`), makeIconPng(size, true));
  }
}

function writeManifest(outDir) {
  const tpl = JSON.parse(readFileSync(join(publicDir, 'manifest.template.json'), 'utf8'));
  if (extensionKey.length > 0) {
    tpl.key = extensionKey;
  } else {
    delete tpl.key;
  }

  const origins = Array.from(new Set([`${webOrigin}/*`, 'http://localhost:3000/*']));
  tpl.externally_connectable = { matches: origins };
  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(tpl, null, 2) + '\n');
  return tpl.version;
}

function copyStaticAssets(outDir) {
  for (const file of ['popup.html', 'offscreen.html', 'permissions.html']) {
    const src = join(publicDir, file);
    if (existsSync(src)) {
      copyFileSync(src, join(outDir, file));
    }
  }
  const workletSrc = resolve(rootDir, '../web/public/worklets/pcm16-framer.js');
  if (existsSync(workletSrc)) {
    const workletsOut = join(outDir, 'worklets');
    mkdirSync(workletsOut, { recursive: true });
    copyFileSync(workletSrc, join(workletsOut, 'pcm16-framer.js'));
  }
}

async function createZip(sourceDir, zipPath) {
  const zip = new JSZip();
  function walk(dir) {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) {
        walk(full);
      } else {
        const rel = relative(sourceDir, full).replace(/\\/g, '/');
        zip.file(rel, readFileSync(full));
      }
    }
  }
  walk(sourceDir);
  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  writeFileSync(zipPath, buffer);
}

async function runBuild() {
  if (!watchMode && existsSync(distDir)) {
    rmSync(distDir, { recursive: true, force: true });
  }
  mkdirSync(distDir, { recursive: true });

  const define = {
    __VINXA_WEB_ORIGIN__: JSON.stringify(webOrigin),
    __VINXA_API_BASE__: JSON.stringify(apiBase),
    __VINXA_SUPABASE_URL__: JSON.stringify(supabaseUrl),
    __VINXA_SUPABASE_ANON_KEY__: JSON.stringify(supabaseAnonKey),
  };

  const common = {
    bundle: true,
    sourcemap: true,
    minify: !watchMode,
    target: 'chrome116',
    define,
    logLevel: 'info',
  };

  const builds = [
    esbuild.build({
      ...common,
      entryPoints: [join(rootDir, 'src/background/index.ts')],
      outfile: join(distDir, 'background.js'),
      format: 'esm',
    }),
    esbuild.build({
      ...common,
      entryPoints: [join(rootDir, 'src/offscreen/offscreen.ts')],
      outfile: join(distDir, 'offscreen.js'),
      format: 'iife',
    }),
    esbuild.build({
      ...common,
      entryPoints: [join(rootDir, 'src/popup/popup.tsx')],
      outfile: join(distDir, 'popup.js'),
      format: 'iife',
      jsx: 'automatic',
      jsxImportSource: 'preact',
    }),
    esbuild.build({
      ...common,
      entryPoints: [join(rootDir, 'src/content/pill.ts')],
      outfile: join(distDir, 'content-pill.js'),
      format: 'iife',
    }),
    esbuild.build({
      ...common,
      entryPoints: [join(rootDir, 'src/content/consent.ts')],
      outfile: join(distDir, 'content-consent.js'),
      format: 'iife',
    }),
    esbuild.build({
      ...common,
      entryPoints: [join(rootDir, 'src/permissions/permissions.ts')],
      outfile: join(distDir, 'permissions.js'),
      format: 'iife',
    }),
  ];

  await Promise.all(builds);
  writeIcons(distDir);
  copyStaticAssets(distDir);
  const version = writeManifest(distDir);
  const zipPath = join(rootDir, `vinxa-live-extension-v${version}.zip`);
  await createZip(distDir, zipPath);
  console.log(`Built extension v${version} -> ${distDir} (${zipPath})`);
}

runBuild().catch((err) => {
  console.error(err);
  process.exit(1);
});

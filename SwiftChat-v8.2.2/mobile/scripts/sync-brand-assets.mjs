#!/usr/bin/env node
/**
 * Pulls the latest app icon from the web app (Super Admin → Branding / PWA icons)
 * into assets/ so the next build uses it as the launcher icon and splash logo.
 *
 *   npm run brand:sync                               # writes assets/*.png
 *   node scripts/sync-brand-assets.mjs --out <dir>   # write somewhere else (preview)
 *
 * Runs automatically on EAS cloud builds (package.json → "eas-build-pre-install").
 * A phone's home-screen icon is baked into the installed app, so a new logo reaches
 * users with the next build / store update — the in-app logo updates live.
 *
 * Never fails the build: on any problem it keeps the current assets and exits 0.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { deflateSync, inflateSync } from "node:zlib";

const ROOT = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const OUT = outIdx >= 0 && args[outIdx + 1] ? resolve(args[outIdx + 1]) : join(ROOT, "assets");

const log = (msg) => console.log(`[brand:sync] ${msg}`);

/** Width/height of a PNG, or null when the bytes are not a PNG. */
function pngSize(buf) {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length < 24 || !sig.every((b, i) => buf[i] === b)) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/**
 * Minimal PNG → RGBA decoder (8-bit, non-interlaced; grey, RGB, palette, grey+alpha, RGBA).
 * No dependencies, because EAS runs this before `npm install`. Returns null if unsupported.
 */
function decodePng(buf) {
  let pos = 8;
  let w = 0,
    h = 0,
    depth = 0,
    type = 0,
    interlace = 0;
  let palette = null,
    trns = null;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const kind = buf.toString("latin1", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (kind === "IHDR") {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      depth = data[8];
      type = data[9];
      interlace = data[12];
    } else if (kind === "PLTE") palette = data;
    else if (kind === "tRNS") trns = data;
    else if (kind === "IDAT") idat.push(data);
    else if (kind === "IEND") break;
    pos += 12 + len;
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (depth !== 8 || interlace !== 0 || !channels) return null;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * channels;
  const px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? px[y * stride + x - channels] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= channels && y > 0 ? px[(y - 1) * stride + x - channels] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c,
          pa = Math.abs(p - a),
          pb = Math.abs(p - b),
          pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[y * stride + x] = v & 0xff;
    }
  }
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const s = i * channels,
      d = i * 4;
    if (type === 6) px.copy(rgba, d, s, s + 4);
    else if (type === 2) {
      px.copy(rgba, d, s, s + 3);
      rgba[d + 3] = 255;
    } else if (type === 0) {
      rgba.fill(px[s], d, d + 3);
      rgba[d + 3] = 255;
    } else if (type === 4) {
      rgba.fill(px[s], d, d + 3);
      rgba[d + 3] = px[s + 1];
    } else {
      const k = px[s];
      if (!palette || k * 3 + 2 >= palette.length) return null;
      palette.copy(rgba, d, k * 3, k * 3 + 3);
      rgba[d + 3] = trns && k < trns.length ? trns[k] : 255;
    }
  }
  return { w, h, rgba };
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function encodePng(w, h, rgba) {
  const chunk = (kind, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(kind, 4, "latin1");
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Android adaptive icons show only the centre ~66% of the foreground, so a full-bleed logo
 * gets its edges cut. Draw the logo at 62% in the middle of a 1024px canvas filled with `bg`.
 */
function padForAdaptive(pngBuf, bg) {
  const img = decodePng(pngBuf);
  if (!img) return null;
  const S = 1024,
    inner = Math.round(S * 0.62),
    off = Math.round((S - inner) / 2);
  const [br, bgc, bb] = [1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16));
  const out = Buffer.alloc(S * S * 4);
  for (let i = 0; i < S * S; i++) out.set([br, bgc, bb, 255], i * 4);
  for (let y = 0; y < inner; y++) {
    for (let x = 0; x < inner; x++) {
      // bilinear sample
      const fx = ((x + 0.5) * img.w) / inner - 0.5,
        fy = ((y + 0.5) * img.h) / inner - 0.5;
      const x0 = Math.max(0, Math.floor(fx)),
        y0 = Math.max(0, Math.floor(fy));
      const x1 = Math.min(img.w - 1, x0 + 1),
        y1 = Math.min(img.h - 1, y0 + 1);
      const tx = Math.min(1, Math.max(0, fx - x0)),
        ty = Math.min(1, Math.max(0, fy - y0));
      const at = (xx, yy, c) => img.rgba[(yy * img.w + xx) * 4 + c];
      const d = ((y + off) * S + (x + off)) * 4;
      const s = [0, 1, 2, 3].map(
        (c) =>
          (at(x0, y0, c) * (1 - tx) + at(x1, y0, c) * tx) * (1 - ty) +
          (at(x0, y1, c) * (1 - tx) + at(x1, y1, c) * tx) * ty,
      );
      const a = s[3] / 255;
      for (let c = 0; c < 3; c++) out[d + c] = Math.round(s[c] * a + out[d + c] * (1 - a));
    }
  }
  return encodePng(S, S, out);
}

async function download(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const size = pngSize(buf);
  if (!size) throw new Error(`not a PNG: ${url}`);
  if (size.width !== size.height || size.width < 192) {
    throw new Error(`icon must be square and ≥192px (got ${size.width}×${size.height}): ${url}`);
  }
  return { buf, size };
}

/** Largest PNG icon with the given purpose (manifest `purpose` may list several words). */
function pick(icons, purpose) {
  const side = (i) =>
    Math.max(
      ...String(i.sizes ?? "0x0")
        .split(/\s+/)
        .map((s) => parseInt(s, 10) || 0),
    );
  return icons
    .filter(
      (i) =>
        i?.src &&
        String(i.purpose ?? "any")
          .split(/\s+/)
          .includes(purpose),
    )
    .filter((i) => !i.type || i.type === "image/png")
    .sort((a, b) => side(b) - side(a))[0];
}

async function main() {
  const app = JSON.parse(readFileSync(join(ROOT, "app.json"), "utf8"));
  const base = String(app.expo?.extra?.API_BASE_URL ?? "").replace(/\/+$/, "");
  if (!/^https?:\/\//.test(base) || /your-domain\.com/.test(base)) {
    log("API_BASE_URL is not set in app.json → expo.extra — keeping the current icons.");
    return;
  }

  const res = await fetch(`${base}/api/public/manifest.webmanifest`, {
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`manifest ${res.status}`);
  const manifest = await res.json();
  const icons = manifest.icons ?? [];
  const primary = pick(icons, "any");
  if (!primary) {
    log("No PNG app icon uploaded in Super Admin yet — keeping the current icons.");
    return;
  }
  const mainIcon = await download(new URL(primary.src, `${base}/`).toString());

  // Adaptive-icon background: the logo's own corner colour when it is opaque,
  // otherwise the web app's manifest background colour, otherwise white.
  const decoded = decodePng(mainIcon.buf);
  const hex = (r, g, b) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  const corner = decoded && decoded.rgba[3] === 255 ? hex(...decoded.rgba.subarray(0, 3)) : null;
  const manifestBg = /^#[0-9a-f]{6}$/i.test(manifest.background_color ?? "")
    ? manifest.background_color
    : null;
  const adaptive = padForAdaptive(mainIcon.buf, corner ?? manifestBg ?? "#ffffff");

  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "icon.png"), mainIcon.buf); // launcher icon (iOS + legacy Android)
  writeFileSync(join(OUT, "splash-icon.png"), mainIcon.buf); // splash screen logo
  writeFileSync(join(OUT, "brand-logo.png"), mainIcon.buf); // in-app fallback before the live logo loads
  writeFileSync(join(OUT, "adaptive-icon.png"), adaptive ?? mainIcon.buf); // Android adaptive icon
  log(
    `Updated icons from ${base} (${mainIcon.size.width}px${adaptive ? ", adaptive icon padded" : ""}) → ${OUT}`,
  );
}

main().catch((err) => {
  log(`Skipped: ${err.message} — keeping the current icons.`);
});

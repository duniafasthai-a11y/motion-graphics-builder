// packages/template-engine/packager.js
// Portable JSON & ZIP (zero-dependency CRC32 STORE ZIP) exporter and importer.
// Compatible with Desktop browsers, Mobile PWA, and Capacitor WebView.

import { validateTemplate, cloneTemplate } from "./validator.js";

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function strToBytes(str) {
  return new TextEncoder().encode(str);
}

function bytesToStr(bytes) {
  return new TextDecoder("utf-8").decode(bytes);
}

function dataUriToBytes(dataUri) {
  const [meta, b64] = dataUri.split(",");
  const mimeMatch = /^data:([^;]+);base64$/i.exec(meta || "");
  if (!mimeMatch || !b64) return null;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  const extMap = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/svg+xml": "svg",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/webm": "webm"
  };
  return { bytes: out, mime: mimeMatch[1], ext: extMap[mimeMatch[1]] || "bin" };
}

function bytesToDataUri(bytes, mime) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(bin)}`;
}

// Build standard ZIP file (STORE method 0 — universal, fast, no external deps)
export function buildZipBlob(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = strToBytes(file.name);
    const data = file.bytes instanceof Uint8Array ? file.bytes : strToBytes(file.bytes);
    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    localParts.push(local, data);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length + data.length;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, end], { type: "application/zip" });
}

// Parse STORE ZIP files (also falls back gracefully for deflated ZIP via DecompressionStream)
export async function parseZipBuffer(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  const entries = {};
  let pos = 0;

  while (pos + 30 <= bytes.length) {
    const sig = view.getUint32(pos, true);
    if (sig !== 0x04034b50) break;
    const method = view.getUint16(pos + 8, true);
    const compSize = view.getUint32(pos + 18, true);
    const nameLen = view.getUint16(pos + 26, true);
    const extraLen = view.getUint16(pos + 28, true);
    const name = bytesToStr(bytes.subarray(pos + 30, pos + 30 + nameLen));
    const dataStart = pos + 30 + nameLen + extraLen;
    const rawSlice = bytes.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      entries[name] = rawSlice.slice();
    } else if (method === 8 && typeof DecompressionStream !== "undefined") {
      const ds = new DecompressionStream("deflate-raw");
      const writer = ds.writable.getWriter();
      writer.write(rawSlice);
      writer.close();
      const resp = new Response(ds.readable);
      entries[name] = new Uint8Array(await resp.arrayBuffer());
    } else {
      throw new Error(`Unsupported ZIP compression method (${method}) for ${name}.`);
    }
    pos = dataStart + compSize;
  }
  return entries;
}

export function exportTemplateAsJson(template) {
  const result = validateTemplate(template);
  if (!result.valid) {
    throw new Error("Template validation failed: " + result.errors.join(" "));
  }
  const json = JSON.stringify(template, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  triggerDownload(blob, `${template.id}.mgtemplate.json`);
  return { filename: `${template.id}.mgtemplate.json`, sizeBytes: blob.size };
}

export function exportTemplateAsZip(template, previewDataUrl = null) {
  const result = validateTemplate(template);
  if (!result.valid) {
    throw new Error("Template validation failed: " + result.errors.join(" "));
  }
  const packaged = cloneTemplate(template);
  const files = [];
  const assetManifest = [];

  // Include rendered final design preview image at ZIP root so users immediately see the finished output
  if (typeof previewDataUrl === "string" && previewDataUrl.startsWith("data:image/")) {
    const prev = dataUriToBytes(previewDataUrl);
    if (prev) {
      files.push({ name: `preview.${prev.ext}`, bytes: prev.bytes });
      packaged.preview = { ...(packaged.preview || {}), renderedFile: `preview.${prev.ext}` };
    }
  }

  packaged.layers.forEach((layer) => {
    if ((layer.type === "image" || layer.type === "video") && typeof layer.src === "string" && layer.src.startsWith("data:")) {
      const decoded = dataUriToBytes(layer.src);
      if (decoded) {
        const assetPath = `assets/${layer.id}.${decoded.ext}`;
        files.push({ name: assetPath, bytes: decoded.bytes });
        assetManifest.push({ id: layer.id, path: assetPath, mime: decoded.mime });
        layer.src = assetPath;
      }
    }
  });

  packaged.assets = assetManifest;
  files.unshift({
    name: "manifest.json",
    bytes: strToBytes(JSON.stringify({
      packageFormat: "mg-builder-zip-v1",
      schemaVersion: "1.0.0",
      templateId: packaged.id,
      exportedAt: new Date().toISOString(),
      assetCount: assetManifest.length
    }, null, 2))
  });
  files.push({
    name: "template.json",
    bytes: strToBytes(JSON.stringify(packaged, null, 2))
  });

  const blob = buildZipBlob(files);
  const filename = `${packaged.id}.mgtemplate.zip`;
  triggerDownload(blob, filename);
  return { filename, sizeBytes: blob.size, assetCount: assetManifest.length };
}

export async function importTemplateFromFile(file) {
  const name = (file.name || "").toLowerCase();
  let template;

  if (name.endsWith(".zip") || file.type === "application/zip") {
    const buffer = await file.arrayBuffer();
    const entries = await parseZipBuffer(buffer);
    const tplBytes = entries["template.json"];
    if (!tplBytes) {
      throw new Error("ZIP package is missing template.json.");
    }
    template = JSON.parse(bytesToStr(tplBytes));
    const manifestMap = {};
    if (Array.isArray(template.assets)) {
      template.assets.forEach((a) => {
        if (a && a.path) manifestMap[a.path] = a.mime || "image/png";
      });
    }
    if (Array.isArray(template.layers)) {
      template.layers.forEach((layer) => {
        if (typeof layer.src === "string" && entries[layer.src]) {
          const mime = manifestMap[layer.src] || guessMime(layer.src);
          layer.src = bytesToDataUri(entries[layer.src], mime);
        }
      });
    }
  } else {
    const text = await file.text();
    template = JSON.parse(text);
  }

  const validation = validateTemplate(template);
  if (!validation.valid) {
    const err = new Error("Invalid template: " + validation.errors.join("; "));
    err.validation = validation;
    throw err;
  }
  return { template, validation };
}

function guessMime(path) {
  const p = path.toLowerCase();
  if (p.endsWith(".png")) return "image/png";
  if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
  if (p.endsWith(".webp")) return "image/webp";
  if (p.endsWith(".svg")) return "image/svg+xml";
  if (p.endsWith(".mp4")) return "video/mp4";
  if (p.endsWith(".webm")) return "video/webm";
  return "application/octet-stream";
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 500);
}

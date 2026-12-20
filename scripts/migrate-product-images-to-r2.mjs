#!/usr/bin/env node
/**
 * Safe, resumable Supabase Storage -> Cloudflare R2 migration.
 *
 * This tool ONLY inventories (dry-run) or copies objects. It NEVER deletes
 * Supabase originals and NEVER updates public.product_images.image_url.
 */
import { createHash } from "node:crypto";

const SUPABASE_URL = required("SUPABASE_URL").replace(/\/$/, "");
const SERVICE_KEY = required("SUPABASE_SERVICE_ROLE_KEY");
const SOURCE_BUCKET = process.env.SOURCE_BUCKET || "product-images";
const R2_BUCKET = process.env.R2_BUCKET || "blstudio-images";
const R2_PUBLIC_BASE_URL = (process.env.R2_PUBLIC_BASE_URL ||
  "https://bl-studio-images.studiobruno136.workers.dev").replace(/\/$/, "");
const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || "";
const R2_TOKEN = process.env.CLOUDFLARE_R2_API_TOKEN || "";
const EXPECTED_OBJECTS = Number(process.env.EXPECTED_OBJECTS || 186);
const EXPECTED_ROWS = Number(process.env.EXPECTED_IMAGE_ROWS || 181);
const EXPECTED_UNLINKED = Number(process.env.EXPECTED_UNLINKED_OBJECTS || 5);
const EXPECTED_BYTES = Number(process.env.EXPECTED_TOTAL_BYTES || 1847190159);
const mode = process.argv[2] || "dry-run";

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}
function encodedPath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}
function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}
async function checkedFetch(url, options, label) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`${label} failed (HTTP ${response.status}): ${detail}`);
  }
  return response;
}
function supabaseHeaders(extra = {}) {
  return { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, ...extra };
}

async function listStorageObjects() {
  const files = [];
  const visitedFolders = new Set();
  async function walk(prefix) {
    if (visitedFolders.has(prefix)) throw new Error(`Repeated Storage folder: ${prefix}`);
    visitedFolders.add(prefix);
    let offset = 0;
    while (true) {
      const response = await checkedFetch(
        `${SUPABASE_URL}/storage/v1/object/list/${encodeURIComponent(SOURCE_BUCKET)}`,
        {
          method: "POST",
          headers: supabaseHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            prefix,
            limit: 1000,
            offset,
            sortBy: { column: "name", order: "asc" },
          }),
        },
        `Supabase Storage list [${prefix || "/"}]`,
      );
      const entries = await response.json();
      if (!Array.isArray(entries)) throw new Error("Unexpected Storage list response.");
      for (const entry of entries) {
        if (entry.id === null || entry.id === undefined) {
          if (entry.name) await walk(prefix ? `${prefix}/${entry.name}` : entry.name);
          continue;
        }
        const key = prefix ? `${prefix}/${entry.name}` : entry.name;
        const size = Number(entry.metadata?.size);
        if (!Number.isSafeInteger(size) || size < 0) {
          throw new Error(`Missing/invalid size metadata for ${key}`);
        }
        files.push({
          key,
          size,
          contentType: entry.metadata?.mimetype || entry.metadata?.contentType || "application/octet-stream",
        });
      }
      offset += entries.length;
      if (entries.length < 1000) break;
    }
  }
  await walk("");
  files.sort((a, b) => a.key.localeCompare(b.key));
  const keys = new Set();
  for (const file of files) {
    if (keys.has(file.key)) throw new Error(`Duplicate Storage key: ${file.key}`);
    keys.add(file.key);
  }
  return files;
}

async function listImageRows() {
  const rows = [];
  let offset = 0;
  while (true) {
    const response = await checkedFetch(
      `${SUPABASE_URL}/rest/v1/product_images?select=id,image_url&limit=1000&offset=${offset}`,
      { headers: supabaseHeaders({ "Accept": "application/json" }) },
      "Supabase product_images query",
    );
    const page = await response.json();
    if (!Array.isArray(page)) throw new Error("Unexpected product_images response.");
    rows.push(...page);
    offset += page.length;
    if (page.length < 1000) break;
  }
  return rows;
}

function getLegacyKey(imageUrl) {
  if (typeof imageUrl !== "string") return null;
  try {
    const url = new URL(imageUrl);
    const prefix = `/storage/v1/object/public/${SOURCE_BUCKET}/`;
    if (!url.pathname.startsWith(prefix)) return null;
    return url.pathname.slice(prefix.length).split("/").map(decodeURIComponent).join("/");
  } catch {
    return null;
  }
}

async function verifyExisting(key, expectedSize, expectedHash) {
  const url = `${R2_PUBLIC_BASE_URL}/public/${encodedPath(key)}`;
  // The public Worker may not emit Content-Length on HEAD; GET is the
  // authoritative integrity check and also works with streamed R2 metadata.
  const get = await fetch(url);
  if (get.status === 404) return false;
  if (!get.ok) throw new Error(`R2 read-back failed for ${key}: HTTP ${get.status}`);
  const body = Buffer.from(await get.arrayBuffer());
  if (body.length !== expectedSize || sha256(body) !== expectedHash) {
    throw new Error(`R2 key collision/integrity failure for ${key}. Nothing overwritten.`);
  }
  return true;
}

async function copyOne(file) {
  const sourceUrl = `${SUPABASE_URL}/storage/v1/object/public/${SOURCE_BUCKET}/${encodedPath(file.key)}`;
  const source = await checkedFetch(sourceUrl, {}, `Supabase download [${file.key}]`);
  const body = Buffer.from(await source.arrayBuffer());
  if (body.length !== file.size) {
    throw new Error(`Source size mismatch for ${file.key}: expected ${file.size}, received ${body.length}`);
  }
  const digest = sha256(body);
  if (await verifyExisting(file.key, file.size, digest)) {
    console.log(`SKIP verified existing: ${file.key} (${file.size} bytes)`);
    return;
  }

  const apiUrl = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/r2/buckets/${R2_BUCKET}/objects/${encodedPath(file.key)}`;
  const upload = await checkedFetch(apiUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${R2_TOKEN}`,
      "Content-Type": file.contentType,
      "Content-Length": String(body.length),
    },
    body,
  }, `R2 upload [${file.key}]`);
  const uploadResult = await upload.json();
  if (uploadResult?.success !== true) {
    throw new Error(`Cloudflare did not confirm upload for ${file.key}: ${JSON.stringify(uploadResult?.errors || uploadResult).slice(0, 500)}`);
  }

  if (!(await verifyExisting(file.key, file.size, digest))) {
    throw new Error(`R2 verification failed after upload: ${file.key}`);
  }
  console.log(`COPIED + SHA-256 verified: ${file.key} (${file.size} bytes)`);
}

async function main() {
  if (!["dry-run", "copy"].includes(mode)) {
    throw new Error("Mode must be dry-run or copy. URL updates/deletions are intentionally not supported.");
  }
  const [files, rows] = await Promise.all([listStorageObjects(), listImageRows()]);
  const rowKeys = rows.map(row => ({ id: row.id, key: getLegacyKey(row.image_url) }))
    .filter(row => row.key !== null);
  const fileKeys = new Set(files.map(file => file.key));
  const missing = rowKeys.filter(row => !fileKeys.has(row.key));
  const linkedKeys = new Set(rowKeys.map(row => row.key));
  const unlinked = files.filter(file => !linkedKeys.has(file.key));
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);

  console.log("B&L Studio image migration inventory");
  console.log(JSON.stringify({
    mode,
    sourceBucket: SOURCE_BUCKET,
    destinationBucket: R2_BUCKET,
    objects: files.length,
    productImageRows: rows.length,
    legacyLinkedRows: rowKeys.length,
    missingSourceObjects: missing.length,
    unlinkedObjects: unlinked.length,
    totalBytes,
    totalGiB: Number((totalBytes / 1024 ** 3).toFixed(4)),
  }, null, 2));

  if (files.length !== EXPECTED_OBJECTS || rows.length !== EXPECTED_ROWS ||
      rowKeys.length !== EXPECTED_ROWS || unlinked.length !== EXPECTED_UNLINKED ||
      totalBytes !== EXPECTED_BYTES || missing.length !== 0) {
    console.error("SAFETY STOP: inventory differs from the approved baseline. No objects were copied.");
    if (missing.length) console.error("Rows without source object:", JSON.stringify(missing));
    if (unlinked.length) console.log("Unlinked objects (will still be preserved):", JSON.stringify(unlinked.map(x => x.key), null, 2));
    process.exitCode = 2;
    return;
  }

  console.log("Baseline checks passed. All objects, including unlinked extras, are included.");
  if (unlinked.length) {
    console.log("Unlinked objects preserved:", JSON.stringify(unlinked.map(x => x.key), null, 2));
  }
  if (mode === "dry-run") {
    console.log("DRY-RUN ONLY: no R2 writes and no database changes were made.");
    return;
  }

  required("CLOUDFLARE_ACCOUNT_ID");
  required("CLOUDFLARE_R2_API_TOKEN");
  for (let i = 0; i < files.length; i++) {
    await copyOne(files[i]);
    console.log(`Progress: ${i + 1}/${files.length}`);
  }
  console.log("COPY COMPLETE: all source objects were SHA-256 verified in R2.");
  console.log("Database image_url values and Supabase originals were NOT changed.");
}

main().catch(error => {
  console.error("MIGRATION STOPPED:", error.message);
  process.exitCode = 1;
});

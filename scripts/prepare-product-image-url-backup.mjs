#!/usr/bin/env node
/**
 * Prepare (but do not apply) the product_images URL migration.
 * Validates all 181 legacy rows and public R2 targets, then stores an
 * immutable old/new URL snapshot in product_images_r2_migration_backup.
 * This script NEVER updates product_images and NEVER deletes Storage objects.
 */
import { randomUUID } from "node:crypto";

const SUPABASE_URL = required("SUPABASE_URL").replace(/\/$/, "");
const SERVICE_KEY = required("SUPABASE_SERVICE_ROLE_KEY");
const R2_BASE = (process.env.R2_PUBLIC_BASE_URL ||
  "https://bl-studio-images.studiobruno136.workers.dev").replace(/\/$/, "");
const BUCKET = process.env.SOURCE_BUCKET || "product-images";
const EXPECTED_ROWS = Number(process.env.EXPECTED_IMAGE_ROWS || 181);
const RUN_ID = randomUUID();

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}
function headers(extra = {}) {
  return { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, ...extra };
}
function encodeKey(key) {
  return key.split("/").map(encodeURIComponent).join("/");
}
function legacyKey(value) {
  const u = new URL(value);
  const prefix = `/storage/v1/object/public/${BUCKET}/`;
  if (!u.pathname.startsWith(prefix)) throw new Error(`Unexpected/non-legacy image URL: ${value}`);
  return u.pathname.slice(prefix.length).split("/").map(decodeURIComponent).join("/");
}
async function fetchJson(url, options, label) {
  const r = await fetch(url, options);
  if (!r.ok) throw new Error(`${label}: HTTP ${r.status} ${(await r.text()).slice(0, 400)}`);
  return r.json();
}
async function readRows() {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const page = await fetchJson(
      `${SUPABASE_URL}/rest/v1/product_images?select=id,image_url&order=id&limit=500&offset=${offset}`,
      { headers: headers({ Accept: "application/json" }) },
      "Read product_images",
    );
    if (!Array.isArray(page)) throw new Error("Unexpected product_images response.");
    rows.push(...page);
    if (page.length < 500) break;
  }
  return rows;
}
async function verifyPublicTarget(url) {
  const response = await fetch(url);
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`R2 public URL failed: HTTP ${response.status} — ${url}`);
  }
  // Drain the response without buffering image bodies in memory.
  if (response.body) {
    const reader = response.body.getReader();
    while (true) {
      const { done } = await reader.read();
      if (done) break;
    }
  }
}
async function insertBackup(records) {
  const endpoint = `${SUPABASE_URL}/rest/v1/product_images_r2_migration_backup`;
  for (let i = 0; i < records.length; i += 50) {
    const batch = records.slice(i, i + 50);
    const response = await fetch(endpoint, {
      method: "POST",
      headers: headers({
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      }),
      body: JSON.stringify(batch),
    });
    if (!response.ok) {
      throw new Error(`Insert backup batch ${Math.floor(i / 50) + 1}: HTTP ${response.status} ${(await response.text()).slice(0, 400)}`);
    }
    console.log(`Backup rows stored: ${Math.min(i + batch.length, records.length)}/${records.length}`);
  }
}
async function main() {
  const rows = await readRows();
  if (rows.length !== EXPECTED_ROWS) {
    throw new Error(`Safety stop: expected ${EXPECTED_ROWS} rows, found ${rows.length}. No backup written.`);
  }
  const ids = new Set();
  const oldUrls = new Set();
  const newUrls = new Set();
  const records = rows.map(row => {
    if (!row.id || ids.has(row.id)) throw new Error("Missing or duplicate product_images.id.");
    ids.add(row.id);
    const oldUrl = row.image_url;
    if (typeof oldUrl !== "string" || oldUrls.has(oldUrl)) {
      throw new Error("Missing or duplicate legacy image_url. No backup written.");
    }
    oldUrls.add(oldUrl);
    const key = legacyKey(oldUrl);
    const newUrl = `${R2_BASE}/public/${encodeKey(key)}`;
    if (newUrls.has(newUrl)) throw new Error("Duplicate destination URL. No backup written.");
    newUrls.add(newUrl);
    return {
      migration_run_id: RUN_ID,
      image_id: row.id,
      old_image_url: oldUrl,
      new_image_url: newUrl,
    };
  });
  if (records.length !== EXPECTED_ROWS) throw new Error("Backup mapping count mismatch.");

  console.log(`Validating ${records.length} public R2 image URLs before writing backup...`);
  for (let i = 0; i < records.length; i++) {
    await verifyPublicTarget(records[i].new_image_url);
    if ((i + 1) % 25 === 0 || i + 1 === records.length) {
      console.log(`Public R2 URLs validated: ${i + 1}/${records.length}`);
    }
  }

  console.log("All source rows and public R2 destinations validated. Writing backup snapshot only.");
  await insertBackup(records);

  const check = await fetchJson(
    `${SUPABASE_URL}/rest/v1/product_images_r2_migration_backup?select=image_id&migration_run_id=eq.${RUN_ID}`,
    { headers: headers({ Accept: "application/json" }) },
    "Verify backup snapshot",
  );
  if (!Array.isArray(check) || check.length !== EXPECTED_ROWS) {
    throw new Error(`Backup verification failed: expected ${EXPECTED_ROWS}, found ${Array.isArray(check) ? check.length : "invalid response"}.`);
  }
  console.log(JSON.stringify({
    status: "BACKUP_READY",
    migrationRunId: RUN_ID,
    rowsBackedUp: check.length,
    publicR2UrlsValidated: records.length,
    productImagesUpdated: 0,
    supabaseObjectsDeleted: 0,
  }, null, 2));
}
main().catch(error => {
  console.error("PREPARATION STOPPED:", error.message);
  process.exitCode = 1;
});

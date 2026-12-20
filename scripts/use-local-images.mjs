#!/usr/bin/env node
/**
 * Points product images at copies hosted on the site (public/catalog) instead
 * of Vercel Blob.
 *
 *   node scripts/use-local-images.mjs            dry run: report what would change
 *   node scripts/use-local-images.mjs --apply    update the database + data/sneakers.json
 *
 * A Blob URL like https://…vercel-storage.com/catalog/<slug>/<n>.<ext> becomes
 * /catalog/<clean-slug>/<n>.webp, but only when that file exists in public/,
 * so a URL is never pointed at a missing image. Before --apply writes, the old
 * values are saved to scripts/.image-backup-<timestamp>.json.
 */
import { readFileSync, writeFileSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { neon } from "@neondatabase/serverless";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const APPLY = process.argv.includes("--apply");

for (const line of existsSync(path.join(root, ".env.local")) ? readFileSync(path.join(root, ".env.local"), "utf8").split("\n") : []) {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL;
if (!url) { console.error("DATABASE_URL is not set (.env.local)."); process.exit(1); }
const sql = neon(url);

/** Same folder naming the download step used: decoded, lowercased, a-z0-9 and dashes. */
const folder = (slug) => decodeURIComponent(slug).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

let missing = 0;
function localFor(u) {
  if (typeof u !== "string" || !u.includes("vercel-storage.com/catalog/")) return u;
  const [, slug, file] = new URL(u).pathname.split("/").slice(1); // catalog, <slug>, <n>.<ext>
  const local = `/catalog/${folder(decodeURIComponent(slug))}/${file.replace(/\.\w+$/, ".webp")}`;
  if (!existsSync(path.join(root, "public", local))) { missing++; return u; }
  return local;
}

const rows = await sql.query("SELECT id, hero_image, images, colors FROM sneakers ORDER BY id");
const changes = [];
for (const r of rows) {
  const hero = localFor(r.hero_image);
  const images = (r.images ?? []).map(localFor);
  const colors = (r.colors ?? []).map((c) => ({ ...c, image: c.image ? localFor(c.image) : c.image }));
  if (hero !== r.hero_image || JSON.stringify(images) !== JSON.stringify(r.images) || JSON.stringify(colors) !== JSON.stringify(r.colors)) {
    changes.push({ id: r.id, before: { hero_image: r.hero_image, images: r.images, colors: r.colors }, after: { hero, images, colors } });
  }
}
console.log(`${rows.length} products · ${changes.length} to update · ${missing} image(s) left on Blob (no local file)`);
if (changes[0]) console.log("e.g.", changes[0].id, "→", changes[0].after.hero);
if (!APPLY) { console.log("Dry run. Re-run with --apply to write."); process.exit(0); }

const backup = path.join(root, "scripts", `.image-backup-${Date.now()}.json`);
writeFileSync(backup, JSON.stringify(changes.map((c) => ({ id: c.id, ...c.before })), null, 1));
console.log("Backup of old values:", path.relative(root, backup));

for (const c of changes) {
  await sql.query(
    "UPDATE sneakers SET hero_image = $1, images = $2::jsonb, colors = $3::jsonb, updated_at = now() WHERE id = $4",
    [c.after.hero, JSON.stringify(c.after.images), JSON.stringify(c.after.colors), c.id]
  );
}
console.log(`Database: ${changes.length} products updated.`);

// Keep the seed file in step so a re-seed doesn't bring the Blob URLs back.
const dataPath = path.join(root, "data", "sneakers.json");
const data = JSON.parse(readFileSync(dataPath, "utf8"));
for (const s of data) {
  s.heroImage = localFor(s.heroImage);
  s.images = (s.images ?? []).map(localFor);
  s.colors = (s.colors ?? []).map((c) => ({ ...c, image: c.image ? localFor(c.image) : c.image }));
}
writeFileSync(dataPath, JSON.stringify(data, null, 2) + "\n");
console.log("data/sneakers.json updated.");

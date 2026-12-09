// Penyimpanan galeri: satu file JSON per tema + gambar referensi opsional.
// Field internal yang tidak ikut skema tema: ownerId (pemilik) dan sample (tema contoh, terlihat semua user).
import fs from 'node:fs/promises';
import path from 'node:path';
import { normalizeTheme, slugify, isSafeId } from './theme.js';
import { DATA_DIR } from './db.js';

const THEMES = path.join(DATA_DIR, 'themes');
const REFS = path.join(DATA_DIR, 'refs');

await fs.mkdir(THEMES, { recursive: true });
await fs.mkdir(REFS, { recursive: true });

const themePath = (id) => path.join(THEMES, `${id}.json`);

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

function fromRaw(raw, id) {
  const t = normalizeTheme(raw);
  t.id = id;
  t.ownerId = typeof raw.ownerId === 'string' ? raw.ownerId : null;
  t.sample = raw.sample === true;
  return t;
}

async function readAll() {
  const files = (await fs.readdir(THEMES)).filter((f) => f.endsWith('.json'));
  const out = [];
  for (const f of files) {
    try {
      out.push(fromRaw(JSON.parse(await fs.readFile(path.join(THEMES, f), 'utf8')), f.replace(/\.json$/, '')));
    } catch {
      /* file rusak: lewati */
    }
  }
  return out;
}

const byDate = (a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');

// Tema milik user + tema contoh.
export async function listThemes(userId) {
  return (await readAll()).filter((t) => t.sample || (userId && t.ownerId === userId)).sort(byDate);
}

export async function getTheme(id) {
  if (!isSafeId(id) || !(await exists(themePath(id)))) return null;
  return fromRaw(JSON.parse(await fs.readFile(themePath(id), 'utf8')), id);
}

export const canView = (t, user) => !!t && (t.sample || (user && t.ownerId === user.id));
// Template galeri (sample) hanya bisa diubah/dihapus admin, termasuk oleh pembuat aslinya.
export const canEdit = (t, user) => !!t && !!user && (t.sample ? user.role === 'admin' : t.ownerId === user.id);

// Bentuk untuk API: tanpa ownerId, dengan flag mine dan editable (pemilik, atau admin untuk tema contoh).
export function toPublic(t, user) {
  const { ownerId, ...rest } = t;
  return { ...rest, mine: !!user && ownerId === user.id, editable: canEdit(t, user) };
}

async function uniqueId(base) {
  let id = slugify(base);
  let n = 2;
  while (await exists(themePath(id))) id = `${slugify(base)}-${n++}`;
  return id;
}

async function writeTheme(t) {
  await fs.writeFile(themePath(t.id), JSON.stringify(t, null, 2));
}

// Simpan tema untuk user. Kalau id ada tapi bukan miliknya → simpan sebagai salinan baru.
// image = dataURL opsional.
export async function saveTheme(raw, image, user) {
  const now = new Date().toISOString();
  const t = normalizeTheme(raw);
  const existing = t.id ? await getTheme(t.id) : null;
  const own = existing && canEdit(existing, user);
  t.id = own ? existing.id : await uniqueId(t.name);
  t.ownerId = own ? existing.ownerId : user.id;
  // Admin tidak punya "Tema saya": semua yang disimpan admin masuk galeri template.
  if ((own && existing.sample) || user.role === 'admin') t.sample = true;
  t.createdAt = own ? existing.createdAt || now : now;
  t.updatedAt = now;

  const m = image ? /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(image) : null;
  if (m) {
    await removeRef(t.id);
    await fs.writeFile(path.join(REFS, `${t.id}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`), Buffer.from(m[2], 'base64'));
    t.hasRef = true;
  } else if (own) {
    t.hasRef = existing.hasRef;
  } else if (existing && canView(existing, user) && existing.hasRef) {
    // Salinan dari tema yang boleh dilihat: bawa juga gambar referensinya.
    const ref = await getRef(existing.id);
    if (ref) await fs.copyFile(ref.path, path.join(REFS, `${t.id}.${ref.ext}`));
    t.hasRef = !!ref;
  } else {
    t.hasRef = false;
  }
  await writeTheme(t);
  return t;
}

// User pertama mengambil alih tema lama yang belum punya pemilik (dibuat sebelum ada login).
export async function claimUnowned(userId) {
  let n = 0;
  for (const t of await readAll()) {
    if (!t.ownerId && !t.sample) {
      t.ownerId = userId;
      await writeTheme(t);
      n++;
    }
  }
  return n;
}

async function removeRef(id) {
  for (const ext of ['png', 'jpg', 'webp']) await fs.rm(path.join(REFS, `${id}.${ext}`), { force: true });
}

export async function getRef(id) {
  if (!isSafeId(id)) return null;
  for (const ext of ['png', 'jpg', 'webp']) {
    const p = path.join(REFS, `${id}.${ext}`);
    if (await exists(p)) return { path: p, ext };
  }
  return null;
}

export async function deleteTheme(id) {
  if (!isSafeId(id)) return false;
  const had = await exists(themePath(id));
  await fs.rm(themePath(id), { force: true });
  await removeRef(id);
  return had;
}

// ---------- admin ----------
// Semua tema dari semua user (termasuk ownerId) untuk halaman admin.
export async function listAllThemes() {
  return (await readAll()).sort(byDate);
}

export async function setSample(id, sample) {
  const t = await getTheme(id);
  if (!t) return null;
  t.sample = !!sample;
  await writeTheme(t);
  return t;
}

// Hapus semua tema milik user (dipakai saat admin menghapus akun). Tema contoh tidak ikut dihapus.
export async function deleteThemesOf(userId) {
  let n = 0;
  for (const t of await readAll()) {
    if (t.ownerId === userId && !t.sample) {
      await deleteTheme(t.id);
      n++;
    }
  }
  return n;
}

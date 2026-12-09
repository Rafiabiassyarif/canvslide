// Pengaturan yang bisa diubah admin dari /admin tanpa membuka .env.
// Nilai null = ikut .env (atau bawaan). Rahasia (API key, password email) tidak pernah disimpan di sini.
import { jsonFile } from './db.js';

const file = jsonFile('settings.json', {});

const envLimit = () => Math.max(0, Number(process.env.CANVSLIDE_DAILY_LIMIT ?? 30) || 0);
const envRegister = () => process.env.ALLOW_REGISTER !== 'false';
// Batas total generate semua user biasa per hari (rem biaya AI). 0 = tanpa batas.
const envGlobal = () => Math.max(0, Number(process.env.CANVSLIDE_GLOBAL_LIMIT ?? 300) || 0);

export async function getSettings() {
  const s = await file.read();
  return {
    dailyLimit: Number.isInteger(s.dailyLimit) ? s.dailyLimit : envLimit(),
    allowRegister: typeof s.allowRegister === 'boolean' ? s.allowRegister : envRegister(),
    globalLimit: Number.isInteger(s.globalLimit) ? s.globalLimit : envGlobal(),
  };
}

export async function updateSettings(patch = {}) {
  const clean = {};
  if (patch.dailyLimit !== undefined) {
    const n = Number(patch.dailyLimit);
    if (!Number.isInteger(n) || n < 0 || n > 10000) throw Object.assign(new Error('Batas harian harus angka 0–10000.'), { status: 400 });
    clean.dailyLimit = n;
  }
  if (patch.globalLimit !== undefined) {
    const n = Number(patch.globalLimit);
    if (!Number.isInteger(n) || n < 0 || n > 1000000) throw Object.assign(new Error('Batas total harus angka 0–1000000.'), { status: 400 });
    clean.globalLimit = n;
  }
  if (patch.allowRegister !== undefined) {
    if (typeof patch.allowRegister !== 'boolean') throw Object.assign(new Error('Nilai pendaftaran tidak valid.'), { status: 400 });
    clean.allowRegister = patch.allowRegister;
  }
  await file.update((d) => Object.assign(d, clean));
  return getSettings();
}

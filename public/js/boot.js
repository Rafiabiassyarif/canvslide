// Dimuat (bukan module) di <head> halaman bersidebar, sebelum halaman pertama kali digambar.
// Pindah halaman di dalam aplikasi: sidebar & tab bar sudah tampil di halaman sebelumnya,
// jadi animasi masuknya tidak diputar ulang (kelas .warm) supaya perpindahan terasa mulus.
try {
  if (sessionStorage.getItem('cs:warm')) document.documentElement.classList.add('warm');
  sessionStorage.setItem('cs:warm', '1');
} catch {}

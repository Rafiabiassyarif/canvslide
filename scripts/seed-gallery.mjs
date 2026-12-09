// Isi galeri template CanvSlide dengan template bawaan (desain beda-beda).
// Jalankan: node scripts/seed-gallery.mjs          → tambah yang belum ada
//           node scripts/seed-gallery.mjs --force  → timpa template bawaan yang sudah ada
// Template ditulis sebagai tema "sample" tanpa pemilik: tampil di galeri, hanya admin yang bisa edit/hapus.
import fs from 'node:fs/promises';
import path from 'node:path';
import { normalizeTheme } from '../lib/theme.js';
import { DATA_DIR } from '../lib/db.js';

const THEMES = path.join(DATA_DIR, 'themes');
const force = process.argv.includes('--force');

const T = [
  {
    id: 'neo-brutal-oranye',
    name: 'Neo Brutal Oranye',
    tagline: 'Garis hitam tebal, bayangan solid, oranye yang berani.',
    description: 'Gaya neo-brutalism lembut: kartu putih bergaris tebal dengan bayangan hitam tanpa blur, judul bulat tebal, dan stiker miring. Cocok untuk edukasi UMKM, tips bisnis, dan materi pelatihan yang santai.',
    mood: ['berani', 'ceria', 'edukatif'],
    colors: { primary: '#E06A22', secondary: '#FFD166', accent: '#2EC4B6', ink: '#1A1A1A', bg: '#F7F7F7', surface: '#FFFFFF', muted: '#5C5C5C' },
    fonts: { display: 'Lilita One', body: 'Plus Jakarta Sans' },
    typography: { titleCase: 'normal', titleWeight: 400, letterSpacing: 0 },
    shape: { radius: 22, outline: 4, shadowX: 6, shadowY: 6, shadowBlur: 0 },
    background: { pattern: 'dots', patternOpacity: 0.2 },
    decor: ['swoosh', 'plus', 'star4'],
    motion: { enter: 'pop-bounce', tagTilt: -5 },
    format: { kind: 'slides', ratio: '16:9', titleStyle: 'pill', align: 'left', panel: 'card' },
    slides: [
      { type: 'cover', kicker: 'Kelas UMKM Naik Kelas', title: '3 Kebiasaan yang Bikin Usaha Boncos', text: 'Kenali kebiasaan kecil yang diam-diam menguras kas, lalu cara gampang memperbaikinya.', tag: 'Wajib tahu!' },
      { type: 'bullets', title: 'Tanda-tanda kas bocor', items: ['Omzet naik, tapi saldo tidak pernah bertambah', 'Uang usaha dan uang pribadi campur jadi satu', 'Harga jual ditentukan pakai feeling', 'Stok menumpuk tapi tidak laku'], tag: 'Cek sekarang' },
      { type: 'section', title: 'Kebiasaan 1: rekening nyampur', text: 'Masalah paling umum yang bikin pemilik usaha bingung uangnya ke mana.' },
      { type: 'two-column', title: 'Sebelum vs sesudah dipisah', cols: [{ title: 'Sebelum', text: 'Belanja dapur pakai uang usaha, modal ikut terpakai, laporan tidak jelas.' }, { title: 'Sesudah', text: 'Satu rekening khusus usaha, gaji pemilik tetap, untung kelihatan tiap bulan.' }] },
      { type: 'stat', title: 'Hasil setelah 3 bulan', value: '2x', label: 'Lebih cepat tahu untung atau rugi tiap bulan', tag: 'Pisahkan rekening!' },
      { type: 'chart', title: 'Sisa kas per bulan (juta rupiah)', labels: ['Jan', 'Feb', 'Mar', 'Apr'], values: [2, 3.5, 5, 7] },
      { type: 'closing', title: 'Yuk, makin cuan!', text: 'Mulai dari satu kebiasaan minggu ini. Simpan materi ini biar tidak lupa.', buttons: ['Simpan', 'Bagikan'] },
    ],
  },
  {
    id: 'biru-minimalis',
    name: 'Biru Minimalis',
    tagline: 'Bersih, rapi, tanpa hiasan berlebihan.',
    description: 'Putih bersih dengan biru tegas, tanpa kartu dan tanpa bayangan. Tipografi grotesk modern dan banyak ruang kosong. Pas untuk proposal, materi kelas, atau pitch singkat.',
    mood: ['bersih', 'modern', 'profesional'],
    colors: { primary: '#2347D9', secondary: '#B9C6F5', accent: '#14213D', ink: '#0E1E4F', bg: '#FFFFFF', surface: '#F2F5FE', muted: '#5A6785' },
    fonts: { display: 'Space Grotesk', body: 'Inter' },
    typography: { titleCase: 'normal', titleWeight: 700, letterSpacing: -0.02 },
    shape: { radius: 0, outline: 0, shadowX: 0, shadowY: 0, shadowBlur: 0 },
    background: { pattern: 'none', patternOpacity: 0 },
    decor: ['plus', 'arrow'],
    motion: { enter: 'fade', tagTilt: 0 },
    format: { kind: 'slides', ratio: '16:9', titleStyle: 'plain', align: 'left', panel: 'flat' },
    slides: [
      { type: 'cover', kicker: 'Proposal kerja sama · 2027', title: 'Program Reseller untuk Toko Oleh-oleh', text: 'Skema bagi hasil sederhana untuk menambah titik jual tanpa buka cabang baru.' },
      { type: 'bullets', title: 'Masalah yang kami lihat', items: ['Produk bagus, tapi hanya dijual di satu toko', 'Biaya buka cabang terlalu besar', 'Reseller butuh skema yang jelas dan adil'] },
      { type: 'two-column', title: 'Yang kami tawarkan', cols: [{ title: 'Untuk reseller', text: 'Harga khusus, materi promosi siap pakai, dan stok titip tanpa modal di depan.' }, { title: 'Untuk kami', text: 'Jangkauan lebih luas, data penjualan per lokasi, dan nama produk makin dikenal.' }] },
      { type: 'stat', title: 'Target tahun pertama', value: '25', label: 'Titik jual baru di tiga kota' },
      { type: 'chart', title: 'Proyeksi penjualan (ribu unit)', labels: ['Q1', 'Q2', 'Q3', 'Q4'], values: [4, 7, 11, 16] },
      { type: 'closing', title: 'Mari mulai uji coba', text: 'Tiga bulan pertama tanpa biaya pendaftaran.', buttons: ['Hubungi kami'] },
    ],
  },
  {
    id: 'kelas-kapur',
    name: 'Kelas Kapur Biru',
    tagline: 'Seperti catatan di papan tulis kelas.',
    description: 'Latar kotak-kotak buku tulis, judul tulisan tangan, dan aksen kuning seperti stabilo. Ramah untuk materi belajar, workshop, dan tutorial langkah demi langkah.',
    mood: ['edukatif', 'santai', 'ramah'],
    colors: { primary: '#2F6FD6', secondary: '#9CC3F5', accent: '#F2C14E', ink: '#14213D', bg: '#EEF4FB', surface: '#FFFFFF', muted: '#4A5A75' },
    fonts: { display: 'Caveat', body: 'Nunito' },
    typography: { titleCase: 'normal', titleWeight: 700, letterSpacing: 0 },
    shape: { radius: 14, outline: 3, shadowX: 4, shadowY: 4, shadowBlur: 0 },
    background: { pattern: 'grid', patternOpacity: 0.22 },
    decor: ['plus', 'squiggle', 'star4', 'sparkle'],
    motion: { enter: 'pop-bounce', tagTilt: -4 },
    format: { kind: 'slides', ratio: '16:9', titleStyle: 'underline', align: 'left', panel: 'card' },
    slides: [
      { type: 'cover', kicker: 'Workshop · Pertemuan 2', title: 'Foto Produk Pakai HP: dari Nol sampai Siap Jual', text: 'Cahaya, sudut, dan latar sederhana yang bikin produk kelihatan mahal.', tag: 'Praktik langsung' },
      { type: 'section', title: 'Bagian 1: cahaya dulu', text: 'Kamera bagus kalah sama cahaya yang pas.' },
      { type: 'bullets', title: 'Yang perlu disiapkan', items: ['HP dengan lensa bersih', 'Jendela dengan cahaya pagi', 'Karton putih sebagai pemantul', 'Latar polos: kain atau kertas'] },
      { type: 'image-text', title: 'Contoh susunan sederhana', text: 'Letakkan produk dekat jendela, karton putih di sisi berlawanan, lalu foto sedikit dari atas. Bayangan jadi lembut dan warna lebih jujur.' },
      { type: 'quote', text: 'Foto yang jelas menjual lebih cepat daripada foto yang ramai.', by: 'Catatan kelas' },
      { type: 'closing', title: 'PR minggu ini', text: 'Foto tiga produkmu dengan cara tadi, lalu bandingkan dengan foto lama.', buttons: ['Kumpulkan tugas'] },
    ],
  },
  {
    id: 'pastel-bakery',
    name: 'Pastel Bakery',
    tagline: 'Manis, lembut, dan bikin lapar.',
    description: 'Pink pastel dan krem dengan bentuk blob membulat, judul huruf sambung yang manis. Dibuat untuk post feed toko kue, katering, dan jualan makanan rumahan.',
    mood: ['manis', 'lembut', 'feminin'],
    colors: { primary: '#E86A92', secondary: '#FFD6E0', accent: '#7BC8A4', ink: '#4A2C35', bg: '#FFF4EE', surface: '#FFFFFF', muted: '#9A7480' },
    fonts: { display: 'Pacifico', body: 'Quicksand' },
    typography: { titleCase: 'normal', titleWeight: 400, letterSpacing: 0 },
    shape: { radius: 32, outline: 0, shadowX: 0, shadowY: 8, shadowBlur: 20 },
    background: { pattern: 'dots', patternOpacity: 0.12 },
    decor: ['blob', 'sparkle', 'circle'],
    motion: { enter: 'zoom', tagTilt: 4 },
    format: { kind: 'post', ratio: '1:1', titleStyle: 'plain', align: 'center', panel: 'card' },
    slides: [
      { type: 'cover', kicker: 'Menu baru minggu ini', title: 'Bolu Pandan Lumer', text: 'Lembut, wangi pandan asli, isi vla yang meleleh di setiap gigitan.', tag: 'Pre-order dibuka' },
      { type: 'bullets', title: 'Kenapa harus coba?', items: ['Pandan asli, bukan perisa', 'Tanpa pengawet', 'Dibuat pagi, dikirim siang'] },
      { type: 'stat', title: 'Harga perkenalan', value: '35rb', label: 'Per loyang ukuran 18 cm', tag: 'Hemat 20%' },
      { type: 'quote', text: 'Anak-anak minta tambah terus, sampai loyangnya bersih!', by: 'Bu Rina, pelanggan setia' },
      { type: 'closing', title: 'Pesan sekarang', text: 'Kuota terbatas 30 loyang per hari.', buttons: ['Pesan via chat'] },
    ],
  },
  {
    id: 'flash-sale-story',
    name: 'Flash Sale Merah',
    tagline: 'Story promo yang teriak minta diklik.',
    description: 'Merah menyala dengan kuning tegas, judul huruf kapital tinggi, pita penuh, dan bayangan keras. Untuk story/reels promo kilat, diskon, dan pengumuman cepat.',
    mood: ['mendesak', 'energik', 'promo'],
    colors: { primary: '#E2231A', secondary: '#FFE14D', accent: '#111111', ink: '#111111', bg: '#FFF8E7', surface: '#FFFFFF', muted: '#6E5B4B' },
    fonts: { display: 'Bebas Neue', body: 'Montserrat' },
    typography: { titleCase: 'upper', titleWeight: 400, letterSpacing: 0.02 },
    shape: { radius: 6, outline: 4, shadowX: 8, shadowY: 8, shadowBlur: 0 },
    background: { pattern: 'lines', patternOpacity: 0.12 },
    decor: ['star4', 'arrow', 'sparkle'],
    motion: { enter: 'drop', tagTilt: -8 },
    format: { kind: 'story', ratio: '9:16', titleStyle: 'band', align: 'center', panel: 'card' },
    slides: [
      { type: 'cover', kicker: 'Hari ini saja', title: 'Flash Sale 12.12', text: 'Diskon besar untuk semua produk pilihan. Mulai jam 12 siang.', tag: 'Sampai 50%' },
      { type: 'stat', title: 'Diskon terbesar', value: '50%', label: 'Untuk 100 pembeli pertama', tag: 'Buruan!' },
      { type: 'bullets', title: 'Cara ikut', items: ['Follow akun kami', 'Klik link di bio', 'Pakai kode SALE1212'] },
      { type: 'closing', title: 'Jangan sampai kehabisan', text: 'Stok terbatas. Promo berakhir pukul 23.59.', buttons: ['Belanja sekarang'] },
    ],
  },
  {
    id: 'laporan-korporat',
    name: 'Laporan Rapi Navy',
    tagline: 'Dokumen resmi yang tetap enak dibaca.',
    description: 'Navy tua dan emas lembut di atas kertas putih gading, judul serif elegan, isi sans yang jelas. Format A4 untuk laporan bulanan, profil usaha, dan proposal pendanaan.',
    mood: ['resmi', 'tepercaya', 'elegan'],
    colors: { primary: '#1F3A5F', secondary: '#C9A227', accent: '#4F7CAC', ink: '#18222F', bg: '#FBFAF6', surface: '#FFFFFF', muted: '#5B6573' },
    fonts: { display: 'DM Serif Display', body: 'Inter' },
    typography: { titleCase: 'normal', titleWeight: 400, letterSpacing: 0 },
    shape: { radius: 4, outline: 1, shadowX: 0, shadowY: 2, shadowBlur: 6 },
    background: { pattern: 'none', patternOpacity: 0 },
    decor: ['circle'],
    motion: { enter: 'fade', tagTilt: 0 },
    format: { kind: 'document', ratio: 'A4', titleStyle: 'underline', align: 'left', panel: 'flat' },
    slides: [
      { type: 'cover', kicker: 'Laporan bulanan · November 2026', title: 'Kinerja Usaha Konveksi Maju Bersama', text: 'Ringkasan penjualan, biaya produksi, dan rencana bulan depan.' },
      { type: 'bullets', title: 'Ringkasan eksekutif', items: ['Penjualan naik 18% dibanding bulan lalu', 'Biaya bahan turun setelah ganti pemasok', 'Dua pesanan seragam sekolah masuk untuk Januari', 'Satu mesin jahit perlu servis besar'] },
      { type: 'chart', title: 'Penjualan 4 bulan terakhir (juta rupiah)', labels: ['Agu', 'Sep', 'Okt', 'Nov'], values: [62, 70, 74, 87] },
      { type: 'two-column', title: 'Pencapaian dan kendala', cols: [{ title: 'Pencapaian', text: 'Pesanan tepat waktu 96%, keluhan pelanggan turun separuh.' }, { title: 'Kendala', text: 'Lembur menjelang akhir bulan karena pesanan menumpuk di minggu terakhir.' }] },
      { type: 'closing', title: 'Rencana Desember', text: 'Atur jadwal produksi mingguan dan tambah satu penjahit lepas.' },
    ],
  },
  {
    id: 'hijau-organik',
    name: 'Hijau Organik',
    tagline: 'Alami, tenang, dekat dengan alam.',
    description: 'Hijau sage, krem tanah, dan aksen terakota dengan bentuk blob organik dan sudut membulat besar. Cocok untuk produk herbal, pertanian, skincare alami, dan usaha ramah lingkungan.',
    mood: ['alami', 'tenang', 'segar'],
    colors: { primary: '#4F7A55', secondary: '#C8DBB8', accent: '#C9733F', ink: '#223326', bg: '#F3F1E7', surface: '#FFFDF6', muted: '#6E7C68' },
    fonts: { display: 'Fraunces', body: 'DM Sans' },
    typography: { titleCase: 'normal', titleWeight: 700, letterSpacing: -0.01 },
    shape: { radius: 36, outline: 0, shadowX: 0, shadowY: 6, shadowBlur: 18 },
    background: { pattern: 'none', patternOpacity: 0 },
    decor: ['blob', 'circle', 'sparkle'],
    motion: { enter: 'slide-up', tagTilt: -2 },
    format: { kind: 'slides', ratio: '16:9', titleStyle: 'plain', align: 'left', panel: 'card' },
    slides: [
      { type: 'cover', kicker: 'Profil produk', title: 'Teh Rempah Kebun Sendiri', text: 'Dipetik, dijemur, dan dikemas oleh petani lereng gunung.', tag: '100% alami' },
      { type: 'image-text', title: 'Dari kebun ke cangkir', text: 'Daun dipetik pagi hari, dijemur tanpa mesin, lalu dicampur jahe dan serai dari kebun yang sama.' },
      { type: 'bullets', title: 'Manfaat yang dicari pelanggan', items: ['Menghangatkan badan', 'Tanpa gula tambahan', 'Kemasan bisa dipakai ulang'] },
      { type: 'stat', title: 'Petani yang terlibat', value: '40', label: 'Keluarga petani mendapat harga yang adil' },
      { type: 'quote', text: 'Kami menjual hasil kebun, bukan sekadar teh.', by: 'Pendiri' },
      { type: 'closing', title: 'Rasakan sendiri', text: 'Tersedia paket coba isi 5 rasa.', buttons: ['Pesan paket coba'] },
    ],
  },
  {
    id: 'retro-pop',
    name: 'Retro Pop 70-an',
    tagline: 'Warna hangat, garis meliuk, penuh gaya.',
    description: 'Mustard, oranye bata, dan teal dengan zig-zag dan bintang, judul membulat ala poster lama. Untuk acara komunitas, bazar, kafe, dan konten yang ingin tampil beda.',
    mood: ['retro', 'seru', 'hangat'],
    colors: { primary: '#D9622B', secondary: '#F2B33D', accent: '#2A7F7A', ink: '#3A2418', bg: '#FBEBCF', surface: '#FFF7E8', muted: '#8B6A4E' },
    fonts: { display: 'Righteous', body: 'Nunito' },
    typography: { titleCase: 'normal', titleWeight: 400, letterSpacing: 0.01 },
    shape: { radius: 26, outline: 3, shadowX: 5, shadowY: 5, shadowBlur: 0 },
    background: { pattern: 'dots', patternOpacity: 0.16 },
    decor: ['squiggle', 'star4', 'circle', 'swoosh'],
    motion: { enter: 'pop-bounce', tagTilt: 6 },
    format: { kind: 'slides', ratio: '4:3', titleStyle: 'pill', align: 'center', panel: 'card' },
    slides: [
      { type: 'cover', kicker: 'Akhir pekan ini', title: 'Bazar Kreatif Kampung Kita', text: 'Kuliner, kerajinan, musik akustik, dan lomba anak dalam satu lapangan.', tag: 'Gratis masuk' },
      { type: 'bullets', title: 'Ada apa saja?', items: ['40 tenant UMKM lokal', 'Panggung musik sore', 'Lomba mewarnai anak', 'Pojok tukar buku'] },
      { type: 'two-column', title: 'Jadwal', cols: [{ title: 'Sabtu', text: 'Buka 15.00, musik mulai 17.00, lomba anak 16.00.' }, { title: 'Minggu', text: 'Buka 08.00, senam pagi, pengumuman lomba 11.00.' }] },
      { type: 'stat', title: 'Tahun lalu', value: '3.200', label: 'Pengunjung datang dalam dua hari' },
      { type: 'closing', title: 'Sampai ketemu!', text: 'Daftar jadi tenant sebelum kuota habis.', buttons: ['Daftar tenant', 'Lihat lokasi'] },
    ],
  },
  {
    id: 'tech-neon',
    name: 'Malam Neon',
    tagline: 'Gelap, tajam, dengan aksen hijau neon.',
    description: 'Latar biru malam dengan teks terang dan aksen hijau neon, font teknikal bersudut, pola grid halus. Untuk produk digital, aplikasi, kelas teknologi, dan konten AI.',
    mood: ['futuristik', 'teknologi', 'tajam'],
    colors: { primary: '#B6FF3C', secondary: '#7C5CFF', accent: '#22D3EE', ink: '#EAF2FF', bg: '#0E1022', surface: '#171A33', muted: '#9AA3C7' },
    fonts: { display: 'Chakra Petch', body: 'Space Grotesk' },
    typography: { titleCase: 'upper', titleWeight: 700, letterSpacing: 0.03 },
    shape: { radius: 10, outline: 1, shadowX: 0, shadowY: 0, shadowBlur: 24 },
    background: { pattern: 'grid', patternOpacity: 0.1 },
    decor: ['plus', 'sparkle', 'arrow'],
    motion: { enter: 'zoom', tagTilt: 0 },
    format: { kind: 'slides', ratio: '16:9', titleStyle: 'plain', align: 'left', panel: 'card' },
    slides: [
      { type: 'cover', kicker: 'Kelas AI untuk UMKM', title: 'Bikin Konten Seminggu dalam Satu Jam', text: 'Pakai AI untuk ide, caption, gambar, dan jadwal posting.', tag: 'Praktis' },
      { type: 'section', title: 'Alur kerja', text: 'Ide, tulis, desain, jadwalkan.' },
      { type: 'bullets', title: 'Langkah cepat', items: ['Tulis 7 ide dari pertanyaan pelanggan', 'Minta AI bikin draf caption', 'Edit pakai gaya bahasamu sendiri', 'Jadwalkan sekaligus untuk seminggu'] },
      { type: 'chart', title: 'Waktu kerja per minggu (jam)', labels: ['Manual', 'Dengan AI'], values: [9, 2] },
      { type: 'stat', title: 'Waktu yang dihemat', value: '7 jam', label: 'Bisa dipakai untuk melayani pelanggan' },
      { type: 'closing', title: 'Coba hari ini', text: 'Mulai dari satu ide, satu caption, satu gambar.', buttons: ['Mulai sekarang'] },
    ],
  },
  {
    id: 'editorial-elegan',
    name: 'Editorial Elegan',
    tagline: 'Seperti halaman majalah gaya hidup.',
    description: 'Hitam, putih tulang, dan aksen emas dengan judul serif kontras tinggi yang rata tengah. Tanpa kartu, banyak ruang. Untuk brand fashion, butik, fotografi, dan katalog premium.',
    mood: ['mewah', 'tenang', 'editorial'],
    colors: { primary: '#141414', secondary: '#E9E1D3', accent: '#B08D57', ink: '#141414', bg: '#F8F5EF', surface: '#FFFFFF', muted: '#77706A' },
    fonts: { display: 'Playfair Display', body: 'Manrope' },
    typography: { titleCase: 'normal', titleWeight: 700, letterSpacing: -0.01 },
    shape: { radius: 0, outline: 0, shadowX: 0, shadowY: 0, shadowBlur: 0 },
    background: { pattern: 'none', patternOpacity: 0 },
    decor: ['circle'],
    motion: { enter: 'fade', tagTilt: 0 },
    format: { kind: 'slides', ratio: '16:9', titleStyle: 'plain', align: 'center', panel: 'flat' },
    slides: [
      { type: 'cover', kicker: 'Koleksi musim hujan', title: 'Tenun dalam Keseharian', text: 'Kain tradisional dengan potongan modern untuk dipakai setiap hari.' },
      { type: 'quote', text: 'Setiap helai menyimpan cerita penenunnya.', by: 'Catatan desainer' },
      { type: 'image-text', title: 'Dibuat dengan tangan', text: 'Satu kain memerlukan dua sampai tiga minggu di alat tenun kayu. Setiap motif sedikit berbeda, dan justru itu keistimewaannya.' },
      { type: 'two-column', title: 'Dua pilihan potongan', cols: [{ title: 'Outer longgar', text: 'Dipadukan dengan kaus polos atau kemeja putih.' }, { title: 'Rok lipit', text: 'Ringan untuk kerja, tetap rapi untuk acara.' }] },
      { type: 'closing', title: 'Lihat koleksi lengkap', text: 'Tersedia dalam jumlah terbatas.', buttons: ['Buka katalog'] },
    ],
  },
  {
    id: 'carousel-ungu',
    name: 'Carousel Ungu Lime',
    tagline: 'Carousel edukasi yang bikin orang geser terus.',
    description: 'Ungu tua dan hijau lime yang kontras, judul lebar tebal, kartu bergaris dan bayangan pendek. Format 4:5 untuk carousel Instagram berisi tips, langkah, dan data singkat.',
    mood: ['segar', 'percaya diri', 'muda'],
    colors: { primary: '#5B2EFF', secondary: '#D4FF4F', accent: '#FF6B9A', ink: '#1B1040', bg: '#F4F0FF', surface: '#FFFFFF', muted: '#6C6390' },
    fonts: { display: 'Unbounded', body: 'Plus Jakarta Sans' },
    typography: { titleCase: 'normal', titleWeight: 800, letterSpacing: -0.02 },
    shape: { radius: 20, outline: 3, shadowX: 4, shadowY: 4, shadowBlur: 0 },
    background: { pattern: 'dots', patternOpacity: 0.14 },
    decor: ['sparkle', 'star4', 'arrow'],
    motion: { enter: 'slide-up', tagTilt: -3 },
    format: { kind: 'post', ratio: '4:5', titleStyle: 'pill', align: 'left', panel: 'card' },
    slides: [
      { type: 'cover', kicker: 'Geser untuk lihat', title: '5 Cara Caption Jualan Nggak Garing', text: 'Biar orang berhenti scroll dan mulai nanya harga.', tag: 'Simpan dulu' },
      { type: 'bullets', title: 'Buka dengan masalah', items: ['Tulis keluhan pelanggan di kalimat pertama', 'Pakai bahasa mereka, bukan bahasa iklan'] },
      { type: 'bullets', title: 'Tunjukkan bukti', items: ['Foto sebelum dan sesudah', 'Kutipan testimoni asli'] },
      { type: 'stat', title: 'Hasil uji coba', value: '+64%', label: 'Lebih banyak pesan masuk setelah caption diganti' },
      { type: 'closing', title: 'Mana yang mau kamu coba dulu?', text: 'Tulis nomornya di komentar.', buttons: ['Ikuti untuk tips lain'] },
    ],
  },
  {
    id: 'menu-kuliner',
    name: 'Menu Pedas Kuliner',
    tagline: 'Story menu yang menggoda selera.',
    description: 'Merah cabai, kuning kunyit, dan krem hangat dengan huruf bulat tebal dan stiker miring. Untuk story menu harian, promo warung, dan katering.',
    mood: ['menggugah selera', 'ramai', 'akrab'],
    colors: { primary: '#C8261B', secondary: '#FFC43D', accent: '#2D6A4F', ink: '#2B1A12', bg: '#FFF3DC', surface: '#FFFFFF', muted: '#7A5A44' },
    fonts: { display: 'Baloo 2', body: 'Rubik' },
    typography: { titleCase: 'normal', titleWeight: 800, letterSpacing: 0 },
    shape: { radius: 24, outline: 3, shadowX: 0, shadowY: 6, shadowBlur: 0 },
    background: { pattern: 'dots', patternOpacity: 0.18 },
    decor: ['star4', 'squiggle', 'sparkle'],
    motion: { enter: 'pop-bounce', tagTilt: -6 },
    format: { kind: 'story', ratio: '9:16', titleStyle: 'pill', align: 'center', panel: 'card' },
    slides: [
      { type: 'cover', kicker: 'Menu hari ini', title: 'Ayam Geprek Sambal Matah', text: 'Ayam renyah, sambal matah segar, nasi hangat. Level pedas bisa pilih.', tag: 'Best seller' },
      { type: 'bullets', title: 'Pilih level pedasmu', items: ['Level 1: aman buat semua', 'Level 3: mulai berkeringat', 'Level 5: khusus pemberani'] },
      { type: 'stat', title: 'Paket hemat', value: '20rb', label: 'Nasi, ayam geprek, es teh manis' },
      { type: 'closing', title: 'Pesan antar sekarang', text: 'Buka 10.00–21.00 setiap hari.', buttons: ['Pesan via chat'] },
    ],
  },
];

await fs.mkdir(THEMES, { recursive: true });
const now = new Date().toISOString();
let added = 0;
let skipped = 0;
for (const raw of T) {
  const file = path.join(THEMES, `${raw.id}.json`);
  const exists = await fs.access(file).then(() => true, () => false);
  if (exists && !force) {
    skipped++;
    continue;
  }
  const t = normalizeTheme({ ...raw, source: 'prompt' });
  t.id = raw.id;
  t.ownerId = null;
  t.sample = true;
  t.createdAt = now;
  t.updatedAt = now;
  await fs.writeFile(file, JSON.stringify(t, null, 2));
  added++;
}
console.log(`Template galeri: ${added} ditulis, ${skipped} dilewati (sudah ada).`);

# StellarSplit

Patungan tanpa ribet di Stellar testnet. Buat patungan, tiap peserta dapat QR
dan link bayar XLM dengan memo unik, dashboard menandai siapa sudah lunas
otomatis dari data Horizon, lengkap dengan bukti tx hash.

![Dashboard lunas](docs/screenshot-dashboard-lunas.png)

Video demo rekaman layar 85 detik: `docs/demo-stellarsplit.mp4`

## Masalah

Patungan makan, kos, trip, atau iuran komunitas biasanya ditagih satu satu
lewat chat, lalu bendahara mencocokkan transfer masuk manual. Siapa sudah
bayar dan siapa belum jadi tidak jelas.

## Cara kerja

1. Bendahara mengisi judul, total XLM, nama peserta, dan alamat penerima
   Stellar testnet.
2. App membagi total rata dalam stroop (sisa 1 stroop dibagikan ke peserta
   awal, jadi jumlah bagian selalu persis sama dengan total).
3. Tiap peserta mendapat memo unik format `SS-<id>-<nomor>`, link pembayaran
   SEP-7 (`web+stellar:pay`, termasuk `network_passphrase` testnet), dan QR
   code yang dibuat lokal di browser.
4. Dashboard mengecek Horizon testnet
   (`/accounts/<penerima>/payments?join=transactions`, polling 15 detik plus
   tombol cek manual). Pembayaran native masuk yang memo transaksinya cocok
   dan jumlahnya mencukupi bagian peserta langsung menandai peserta itu
   LUNAS, tx hash ditampilkan dengan link explorer testnet.
5. Data patungan tersimpan di localStorage browser dan bisa diekspor JSON.

## Run lokal

Satu perintah sesudah clone:

```bash
npm install && npm run dev
```

Lalu buka http://127.0.0.1:5173/

Build produksi: `npm run build`, hasilnya statis di `dist/`.

## Bukti jalan di Stellar testnet

Pembayaran patungan contoh 10 XLM dengan memo `SS-DEMO21-1`, dibuat dan
diverifikasi lewat `scripts/seed-demo.mjs` pada 21 Des 2026:

- Penerima testnet: `GABC3ZD2YJ5FDT4NMSICP2VT2EVVWRAWFPSE3HWR7RX46DSPNJD2QLZP`
- Tx hash: `07d9fb01578cdba68f23daca3dbdda0d2faa30f165eac07ae95540ea71003e11`
- Explorer: https://stellar.expert/explorer/testnet/tx/07d9fb01578cdba68f23daca3dbdda0d2faa30f165eac07ae95540ea71003e11

Script seed membuat wallet testnet sekali pakai, mengisinya lewat Friendbot,
mengirim pembayaran bermemo, lalu memverifikasinya dengan logika yang sama
seperti dashboard. Secret key tidak pernah disimpan atau dicetak.

```bash
node scripts/seed-demo.mjs
```

## Stack

Vite, React, TypeScript, satu halaman. QR dari library `qrcode` lokal
(bundel, bukan CDN). Baca Horizon lewat REST fetch. `@stellar/stellar-sdk`
hanya dipakai script seed demo, tidak masuk bundel browser.

## Batasan MVP (jujur)

- Testnet saja, XLM-nya tidak bernilai. Belum ada mainnet.
- Tanpa login dan tanpa server: data hanya di localStorage browser yang
  membuat patungan, jadi dashboard tidak bisa dibuka peserta dari perangkat
  lain kecuali lewat ekspor JSON.
- Pencocokan lunas bergantung memo: peserta yang membayar tanpa memo atau
  memo diubah tidak akan tertandai otomatis.
- Cek Horizon membaca 100 pembayaran terakhir ke alamat penerima, cukup
  untuk patungan kecil, bukan untuk alamat dengan ribuan transaksi.
- Deploy live dan repo publik menyusul sebelum submit, dist statis siap. Tombol demo satu klik untuk juri
  sudah ada: memuat patungan contoh tetap 30 XLM ke alamat testnet contoh,
  peserta pertama bermemo `SS-DEMO21-1` sudah lunas on-chain sehingga cek
  Horizon langsung menampilkan LUNAS plus bukti tx tanpa juri perlu wallet,
  dua peserta lain menampilkan QR dan link SEP-7 yang bisa dibayar dari
  wallet testnet mana pun.

## Lisensi

MIT.

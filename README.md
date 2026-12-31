# YANDERE: OBSESSION (Android / Spck Editor + Node.js Socket.IO)

Game horor anime 3D Co-op 2–4 pemain menggunakan Three.js dan server Socket.IO sungguhan.

## 1. Uji Langsung di HP (Spck Editor)
1. Ekstrak `YANDERE-OBSESSION.zip` dan impor foldernya ke **Spck Editor**.
2. Buka `index.html` → tekan **Play/Preview** (gunakan mode landscape di Chrome).
3. Tekan **EKSPLORASI SOLO (OFFLINE TEST)** untuk langsung menguji peta sekolah 3D, senter, loker, pintu, puzzle sekering, audio prosedural, dan animasi Yuna.

## 2. Jalankan Server Multiplayer (Termux di Android)
```bash
pkg install nodejs
cd YANDERE-OBSESSION
npm install
npm start
```
Server aktif di `http://localhost:3000`. Untuk tes 2 HP di Wi-Fi/hotspot yang sama, masukkan URL `http://<IP-HP-SERVER>:3000` pada kolom **URL Server Multiplayer**.

## 3. Deploy Online Gratis (Render / Railway)
1. Upload folder proyek ini ke repository GitHub.
2. Di Render.com pilih **New → Web Service** (free tier).
   - Build Command: `npm install`
   - Start Command: `npm start`
3. Catatan hosting gratis: instance dapat tidur (*sleep*) saat tidak dipakai beberapa menit, sehingga koneksi pertama mungkin membutuhkan 20–50 detik untuk bangun.
4. Salin URL HTTPS dari Render ke kolom **URL Server Multiplayer** di game. Satu pemain tekan **BUAT ROOM**, bagikan kode 5 huruf, lalu pemain lain tekan **GABUNG**.

## 4. Build ke APK Android
Setelah di-deploy (atau dibungkus lokal), proyek web ini dapat dikemas menjadi APK menggunakan **Website 2 APK Builder**, **PWABuilder**, atau **Capacitor**.

# Z.ROUTER — Self-Hosted AI Gateway dan Vibe Coding

> Jalankan gateway AI milik sendiri untuk mengarahkan Cursor, Claude Code, Codex, Cline, Copilot, dan client kompatibel lainnya ke OpenAI, Anthropic, OpenRouter, DeepSeek, Ollama, atau provider kompatibel pilihan Anda. Z.ROUTER juga menyediakan dashboard NOC, routing fallback, pemantauan biaya, dan Vibe Coding dengan pembatasan folder project lokal.

## Daftar isi

- [Fitur utama](#fitur-utama)
- [Prasyarat](#prasyarat)
- [Instalasi cepat Windows](#instalasi-cepat-windows)
- [Instalasi cepat Linux](#instalasi-cepat-linux)
- [Instalasi dengan Docker](#instalasi-dengan-docker)
- [Konfigurasi pertama](#konfigurasi-pertama)
- [Hubungkan AI coding client](#hubungkan-ai-coding-client)
- [Vibe Coding dan local folder restriction](#vibe-coding-dan-local-folder-restriction)
- [Preview aplikasi](#preview-aplikasi)
- [Virtual Terminal](#virtual-terminal)
- [GitHub, Notion, dan Local Notes add-ons](#github-notion-dan-local-notes-add-ons)
- [Deployment production](#deployment-production)
- [Backup, update, dan troubleshooting](#backup-update-dan-troubleshooting)
- [Batasan keamanan dan lisensi](#batasan-keamanan-dan-lisensi)

## Fitur utama

| Fitur | Keterangan |
|---|---|
| Gateway kompatibel OpenAI dan Anthropic | Endpoint utama memakai pola `http://HOST:20128/v1`. |
| Multi-provider dan fallback | Tambahkan provider, account, model, dan routing profile melalui dashboard. |
| Dashboard NOC | Tersedia halaman provider, request, routing, biaya, keamanan, backup, dan diagnostics. |
| SQLite lokal | Tidak memerlukan server database eksternal untuk satu instance lokal. |
| Vibe Coding | Membuat kode dengan konteks project lokal, task list otomatis, dan add-on referensi. |
| Local folder restriction | Generated code hanya dapat disimpan ke satu workspace project yang dipilih. |

## Prasyarat

Untuk rilis saat ini, pilih **satu** metode instalasi yang didukung: source install atau Docker. Source install direkomendasikan untuk mencoba aplikasi dan pengembangan lokal, sedangkan Docker cocok untuk instance yang selalu menyala. Paket CLI global `@mikcyber/zrouter` **belum dipublikasikan untuk instalasi umum**; jangan gunakan `npm install -g @mikcyber/zrouter` sampai status distribusi ini diperbarui melalui GitHub Releases resmi.

| Kebutuhan | Source install | Docker |
|---|---:|---:|
| Node.js 20.9+ dan npm | Wajib | Tidak wajib pada host |
| Git | Wajib | Wajib untuk clone repository |
| Docker Engine dan Docker Compose | Tidak wajib | Wajib |
| Bun | Tidak wajib | Tidak wajib pada host; image Docker menyediakannya sendiri |

Unduh Node.js LTS dari [Node.js Downloads][1] dan Git dari [Git Downloads][2]. Untuk Docker, ikuti panduan instalasi resmi [Docker Engine][3].

> **Port default:** Z.ROUTER berjalan pada port **20128**. Semua contoh di README memakai `http://localhost:20128` dan base URL client `http://localhost:20128/v1`.

---

## Instalasi cepat Windows

### 1. Instal Node.js dan Git

Buka **PowerShell sebagai user biasa**. Jika `winget` tersedia, jalankan:

```powershell
winget install OpenJS.NodeJS.LTS
winget install Git.Git
```

Tutup lalu buka ulang PowerShell, kemudian verifikasi:

```powershell
node --version
npm --version
git --version
```

Node.js harus berstatus minimal `v20.9.0`.

### 2. Clone, konfigurasi, dan jalankan

Repository GitHub resmi adalah [`https://github.com/mikcyber/zrouter`](https://github.com/mikcyber/zrouter). Perintah di bawah ini sudah siap disalin apa adanya.

```powershell
git clone https://github.com/mikcyber/zrouter.git zrouter
cd zrouter

Copy-Item .env.example .env
npm ci
npm run db:generate
npm run db:push
npm run dev
```

Tunggu hingga terminal menampilkan URL lokal, lalu buka:

```text
http://localhost:20128
```

Untuk development lokal, login awal adalah:

```text
Username: admin
Password: 123456
```

Tekan `Ctrl+C` pada terminal untuk menghentikan server.

### 3. Verifikasi endpoint gateway

Buka PowerShell baru dan jalankan:

```powershell
Invoke-WebRequest http://localhost:20128/v1/models
```

Respons JSON menunjukkan gateway dapat dijangkau. Model yang tersedia bergantung pada provider dan model yang sudah Anda konfigurasi.

---

## Instalasi cepat Linux

Contoh berikut memakai shell Bash. Instal Node.js 20.9+ dan Git melalui metode yang direkomendasikan distribusi Anda, lalu verifikasi:

```bash
node --version
npm --version
git --version
```

Clone dan jalankan Z.ROUTER:

```bash
git clone https://github.com/mikcyber/zrouter.git zrouter
cd zrouter

cp .env.example .env
npm ci
npm run db:generate
npm run db:push
npm run dev
```

Buka browser pada mesin yang sama:

```text
http://localhost:20128
```

Untuk menguji gateway dari terminal:

```bash
curl http://localhost:20128/v1/models
```

> Jika server Linux tidak memiliki desktop browser, gunakan SSH tunnel atau reverse proxy privat. Jangan langsung membuka dashboard admin ke internet publik tanpa autentikasi production dan boundary jaringan.

---

## Instalasi dengan Docker

Docker Compose menjalankan aplikasi dalam container dan menyimpan SQLite database pada folder host `./data`.

### 1. Clone dan buat file environment

**Windows PowerShell:**

```powershell
git clone https://github.com/mikcyber/zrouter.git zrouter
cd zrouter
Copy-Item .env.example .env
notepad .env
```

**Linux:**

```bash
git clone https://github.com/mikcyber/zrouter.git zrouter
cd zrouter
cp .env.example .env
nano .env
```

### 2. Isi kredensial production

Setidaknya isi nilai berikut di `.env` sebelum Docker dijalankan:

```env
ADMIN_USERNAME=admin
INITIAL_PASSWORD=ganti-dengan-password-kuat-minimal-12-karakter
AUTH_SECRET=ganti-dengan-secret-acak-panjang
```

Jangan gunakan `123456` untuk production. File `.env` diabaikan oleh Git dan tidak boleh di-commit.

### 3. Jalankan container

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f
```

Buka dashboard pada `http://localhost:20128`.

Untuk menghentikan container:

```bash
docker compose down
```

Database tetap ada di `./data/custom.db`. Hapus folder `data` hanya jika Anda memang ingin menghapus seluruh data lokal.

---

## Konfigurasi pertama

### Login development dan production

Dalam mode development (`NODE_ENV=development`), login lokal default adalah `admin` / `123456`. Untuk production, Z.ROUTER memerlukan semua nilai berikut:

| Variabel | Ketentuan production |
|---|---|
| `ADMIN_USERNAME` | Username dashboard yang Anda pilih. |
| `INITIAL_PASSWORD` | Minimal 12 karakter dan tidak boleh `123456`. |
| `AUTH_SECRET` | Secret acak panjang untuk menandatangani session cookie. |
| `NODE_ENV` | Set ke `production`. |

Contoh `.env` production:

```env
DATABASE_URL=file:./db/custom.db
PORT=20128
NODE_ENV=production
ADMIN_USERNAME=admin
INITIAL_PASSWORD=ganti-dengan-password-kuat-minimal-12-karakter
AUTH_SECRET=ganti-dengan-secret-acak-panjang
```

### Tambahkan provider dan model

Setelah berhasil login:

1. Buka dashboard **Providers** atau **Settings**.
2. Tambahkan provider dengan jenis yang sesuai:
   - OpenAI, OpenRouter, DeepSeek, Together, Groq, dan endpoint serupa: `openai-compatible`.
   - Anthropic/Claude: `anthropic-compatible`.
   - ZAI: `zai`.
3. Tambahkan account dan API key provider tersebut.
4. Tambahkan model yang ingin dipakai, misalnya `gpt-4o` atau `claude-sonnet-4-20250514`.
5. Buat atau ubah routing profile, masukkan model ke fallback chain, lalu aktifkan profile tersebut.

> Provider credential diperlukan agar request chat dapat diteruskan. Gateway dapat aktif tanpa provider, tetapi belum dapat menghasilkan respons model sampai provider dan model dikonfigurasi.

### Environment variables

| Variabel | Default | Fungsi |
|---|---|---|
| `DATABASE_URL` | `file:./db/custom.db` | Lokasi database SQLite. Untuk source install default fisiknya berada di `prisma/db/custom.db`. |
| `PORT` | `20128` | Port HTTP aplikasi. |
| `NODE_ENV` | `development` | Gunakan `production` untuk deployment. |
| `ADMIN_USERNAME` | `admin` | Username dashboard. |
| `INITIAL_PASSWORD` | kosong | Password dashboard; wajib dan kuat pada production. |
| `AUTH_SECRET` | kosong | Secret penandatanganan session; wajib pada production. |
| `GITHUB_TOKEN` | kosong | Opsional untuk GitHub private repository atau limit API lebih tinggi. |
| `NOTION_TOKEN` | kosong | Opsional untuk add-on Notion read-only. |
| `NOTION_VERSION` | `2025-09-03` | Override versi API Notion bila diperlukan. |
| `UPDATE_REPOSITORY` | `mikcyber/zrouter` | Repository GitHub resmi dalam format `owner/repository` untuk notifikasi release; override bila Anda memelihara fork sendiri. |
| `UPDATE_CHECK_ENABLED` | `true` | Set `false` untuk menonaktifkan check release GitHub. |

### GitHub release notification

Z.ROUTER dapat menampilkan notifikasi dashboard ketika terdapat **GitHub Release stabil** yang lebih baru. Secara default, instalasi resmi memeriksa metadata release dari `mikcyber/zrouter`. Server hanya membaca metadata release GitHub; server tidak pernah mengunduh, memasang, mengeksekusi, atau mengubah kode secara otomatis.

Setelah sebuah release dibuat, gunakan Git tag dan GitHub Release yang versi semantiknya sesuai dengan field `version` pada `package.json`, misalnya `v0.3.0`. Untuk instalasi resmi, `.env.example` sudah berisi konfigurasi berikut:

```env
UPDATE_REPOSITORY=mikcyber/zrouter
UPDATE_CHECK_ENABLED=true
```

Jika Anda memelihara fork dengan release sendiri, override `UPDATE_REPOSITORY` dengan format `owner/repository` milik fork tersebut, lalu restart Z.ROUTER. Saat dashboard terautentikasi dibuka, aplikasi memeriksa GitHub, menyimpan hasil selama enam jam, dan hanya menampilkan banner jika tersedia release stabil yang lebih baru. Kontrol **Check update** di top bar meminta pembaruan manual. Banner hanya menautkan release notes; administrator tetap wajib membuat backup, meninjau perubahan, dan menerapkan update dengan langkah Git atau Docker yang terdokumentasi.

Set `UPDATE_CHECK_ENABLED=false` untuk menonaktifkan seluruh pemeriksaan update GitHub keluar. Mengosongkan `UPDATE_REPOSITORY` juga menonaktifkan notifikasi repository, tetapi nilai default resmi direkomendasikan untuk instalasi dari repository ini.

### Ubah port

**PowerShell:**

```powershell
$env:PORT = "20129"
npm run dev
```

**Bash:**

```bash
PORT=20129 npm run dev
```

**Docker Compose:**

```bash
PORT=20129 docker compose up -d --build
```

Gunakan port yang sama pada browser dan base URL AI coding client.

---

## Hubungkan AI coding client

Z.ROUTER menggunakan base endpoint:

```text
http://localhost:20128/v1
```

| Client | Konfigurasi |
|---|---|
| Cursor | Settings → Models → Override OpenAI Base URL → `http://localhost:20128/v1` |
| Claude Code | Set `ANTHROPIC_BASE_URL=http://localhost:20128/v1` |
| Cline / Continue / OpenAI SDK | Base URL `http://localhost:20128/v1` |
| Client lain | Gunakan endpoint OpenAI-compatible atau Anthropic-compatible sesuai dukungan client |

### Claude Code

**PowerShell:**

```powershell
$env:ANTHROPIC_BASE_URL = "http://localhost:20128/v1"
$env:ANTHROPIC_API_KEY = "gunakan-api-key-zrouter-atau-string-lokal"
claude
```

**Bash:**

```bash
export ANTHROPIC_BASE_URL=http://localhost:20128/v1
export ANTHROPIC_API_KEY=gunakan-api-key-zrouter-atau-string-lokal
claude
```

### Uji request OpenAI-compatible

```bash
curl http://localhost:20128/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model":"NAMA_MODEL_YANG_SUDAH_DIKONFIGURASI","messages":[{"role":"user","content":"Hello from Z.ROUTER"}]}'
```

Ganti `NAMA_MODEL_YANG_SUDAH_DIKONFIGURASI` dengan nama model pada routing profile aktif.

---

## Vibe Coding dan local folder restriction

Vibe Coding dapat membaca konteks project pada mesin yang menjalankan Z.ROUTER. Ini bekerja untuk source install di Windows/Linux dan untuk Docker **hanya** pada folder yang Anda mount ke container.

### Konfigurasi source install Windows/Linux

1. Buat parent folder khusus untuk project yang boleh dipakai AI. Contoh:
   - Windows: `E:\Projects`
   - Linux: `/home/andi/projects`
2. Simpan project Anda sebagai child folder, misalnya `E:\Projects\my-app` atau `/home/andi/projects/my-app`.
3. Login ke Z.ROUTER → **Vibe Coding** → **Select local folder** → **Configure root**.
4. Masukkan absolute path parent folder tersebut.
5. Pilih satu child project melalui tombol **Select workspace**.

Workspace yang dipilih adalah satu-satunya lokasi tempat Vibe Coding dapat menyimpan generated code. Path simpan harus relatif terhadap workspace:

```text
Benar:  src/features/auth.ts
Benar:  README.md
Ditolak: ../outside.ts
Ditolak: C:\Windows\Temp\outside.ts
Ditolak: /tmp/outside.ts
```

Server menolak absolute path, parent traversal (`..`), dan symbolic-link/junction escape. **Import snapshot** dari browser bersifat read-only dan tidak memberikan izin tulis ke folder browser.

> Jangan menjadikan seluruh drive Windows, root Linux (`/`), atau seluruh home directory sebagai approved root. Gunakan parent folder kecil yang hanya berisi project yang memang ingin Anda akses.

### Konfigurasi Docker untuk local workspace

Docker hanya melihat volume yang di-mount. Tambahkan mount project host ke `docker-compose.yml`:

```yaml
services:
  9router-x:
    volumes:
      - ./data:/data
      # Linux example:
      - /home/andi/projects:/workspace
      # Windows Docker Desktop example:
      # - E:/Projects:/workspace
```

Restart container, lalu set approved root Vibe Coding ke:

```text
/workspace
```

Pilih satu child project sebagai workspace. Jangan mount seluruh disk host ke container.

### Automatic task list

Saat **Auto task list** aktif, setiap generation dapat membuat task list terstruktur berdasarkan request dan konteks project. Anda dapat menandai task selesai atau menekan **Refresh plan** untuk menyusun ulang langkah implementasi.

### Preview aplikasi

Untuk workspace web Node.js yang memiliki `package.json` dan script `dev`, panel **Application Preview** dapat menjalankan preview lokal melalui browser. Klik **Start preview**, periksa command yang ditampilkan, lalu setujui dialog konfirmasi. Z.ROUTER hanya menjalankan script `dev` dari workspace yang sedang dikunci, memakai port loopback sementara (`127.0.0.1`), dan menyediakan tombol **Open preview** serta **Stop**.

> Menjalankan `dev` script berarti menjalankan code project dengan izin user OS yang menjalankan Z.ROUTER. Selalu review project dan script `package.json` sebelum menyetujui preview. AI tidak dapat mengirim command shell bebas ke preview runner.

Preview browser tahap awal ditujukan untuk **source install lokal**, ketika browser dashboard dan Z.ROUTER berjalan pada komputer developer yang sama. Browser preview untuk deployment Docker/remote membutuhkan local companion/bridge atau port mapping yang dikelola khusus; fitur tersebut belum diaktifkan agar container tidak membuka port acak ke jaringan.

Flutter, Android native, dan Windows desktop tidak dipaksa menjadi browser preview. Gunakan browser target Flutter, emulator/perangkat Android, atau desktop runtime yang sesuai setelah SDK toolchain ditambahkan. Panel preview akan menampilkan status handoff yang menjelaskan kebutuhan platform tersebut.

### Project Intelligence dan Action Console

Setelah workspace dipilih, **Project Intelligence** membaca manifest secara statis untuk mengenali profile seperti Node web, Flutter, Android Gradle, .NET, React Native, Electron, Tauri, Python, Go, atau Rust. Tombol **SDK Doctor** memerlukan konfirmasi dan hanya memeriksa keberadaan/versi toolchain host; ia tidak menjalankan build atau menginstal package.

**Action Console** menggantikan terminal npm-only di UI Vibe Coding. Ia menampilkan action yang disetujui berdasarkan profile proyek, misalnya Node test/build, Flutter analyze/test, Gradle test/build, atau .NET restore/test/build. Pengguna memilih action ID, sistem membuat `ApprovalRequest` dengan payload hash dan masa berlaku 15 menit, kemudian pengguna meninjau dan menyetujui action yang tepat sebelum proses dimulai.

Action Console bukan shell bebas. UI, AI, WhatsApp, dan Telegram tidak dapat mengirim command, argument, atau working directory bebas. Server menyusun command dari action registry dan manifest proyek yang sedang dikunci. Output dibatasi, maksimal empat action aktif, dan tombol **Stop** menghentikan process tree. Action run dan approval tercatat di database, tetapi proses aktif masih dikelola dalam memory server; restart Z.ROUTER menghentikan observasi proses tersebut dan belum menyediakan worker/job queue yang tahan restart.

> Build, test, preview, emulator, atau package script tetap menjalankan code proyek dengan izin user OS yang menjalankan Z.ROUTER. Review workspace dan action sebelum approval, gunakan account developer berhak terbatas, dan jangan menjalankan proyek yang tidak dipercaya.

---

## GitHub, Notion, dan Local Notes add-ons

| Add-on | Fungsi | Konfigurasi |
|---|---|---|
| Local Notes | Membaca `.md`, `.mdx`, dan `.txt` dalam workspace aktif. | Tidak membutuhkan token. |
| GitHub Context | Mengambil metadata repository dan maksimal 10 open issue. | Public repo dapat tanpa token; private repo perlu `GITHUB_TOKEN`. |
| Notion Page | Mengambil block teks dari satu Notion page. | Memerlukan `NOTION_TOKEN`, page ID, dan page yang di-share ke integration. |

### GitHub Context

1. Aktifkan **GitHub Context** di panel AI Skills.
2. Masukkan repository dengan format `owner/repository`.
3. Untuk public repository, langsung gunakan add-on.
4. Untuk private repository, tambahkan `GITHUB_TOKEN` read-only ke `.env`, restart Z.ROUTER, lalu gunakan kembali.

### Notion Page

1. Buat Notion integration dengan kemampuan read-content.
2. Share halaman Notion target kepada integration tersebut.
3. Tambahkan `NOTION_TOKEN` ke `.env` server dan restart Z.ROUTER.
4. Aktifkan **Notion Page**, lalu masukkan Notion page ID pada Vibe Coding.

Jangan memasukkan GitHub atau Notion token ke browser, prompt, source code, ataupun Git. Simpan hanya pada `.env` server.

---

## Deployment production

### Source build dan standalone server

Untuk menjalankan hasil build production:

```bash
npm ci
npm run db:generate
npm run db:push
npm run build
npm run start
```

Gunakan `.env` production sebelum menjalankan perintah di atas. `npm run db:push` bersifat non-destructive secara default. Jangan gunakan `npm run db:push:force` pada data penting tanpa backup dan persetujuan eksplisit untuk menerima kemungkinan data loss.

### systemd untuk Linux

Contoh ini menjalankan source install dari `/opt/zrouter`.

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin zrouter
sudo mkdir -p /opt/zrouter
sudo chown -R zrouter:zrouter /opt/zrouter
```

Clone aplikasi dan buat build sebagai user service, lalu buat `/etc/zrouter.env`:

```bash
sudo -u zrouter git clone https://github.com/mikcyber/zrouter.git /opt/zrouter
cd /opt/zrouter
sudo -u zrouter npm ci
sudo -u zrouter npm run db:generate
sudo -u zrouter npm run db:push
sudo -u zrouter npm run build
```

```env
NODE_ENV=production
PORT=20128
DATABASE_URL=file:/opt/zrouter/prisma/db/custom.db
ADMIN_USERNAME=admin
INITIAL_PASSWORD=ganti-dengan-password-kuat-minimal-12-karakter
AUTH_SECRET=ganti-dengan-secret-acak-panjang
# Optional Vibe Coding add-ons
GITHUB_TOKEN=
NOTION_TOKEN=
NOTION_VERSION=2025-09-03
# Optional GitHub release notification
UPDATE_REPOSITORY=
UPDATE_CHECK_ENABLED=true
```

Buat service `/etc/systemd/system/zrouter.service`. Sesuaikan `ExecStart` memakai hasil `command -v npm` apabila lokasi npm berbeda.

```ini
[Unit]
Description=Z.ROUTER AI Gateway
After=network.target

[Service]
Type=simple
User=zrouter
WorkingDirectory=/opt/zrouter
EnvironmentFile=/etc/zrouter.env
ExecStart=/usr/bin/npm run start
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Aktifkan service:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now zrouter
sudo systemctl status zrouter
journalctl -u zrouter -f
```

### Reverse proxy dan akses publik

Dashboard dan endpoint `/api/gateway/*` adalah area administratif. Untuk production, gunakan HTTPS dan private network/VPN atau reverse proxy yang membatasi akses. Jangan mengeksposnya langsung ke internet hanya dengan kredensial development.

---

## Backup dan update

### Lokasi data

| Metode | Lokasi SQLite |
|---|---|
| Source install default | `prisma/db/custom.db` |
| Docker Compose | `./data/custom.db` pada host |

### Backup

Hentikan service sebelum menyalin database untuk backup paling aman.

**Windows source install:**

```powershell
New-Item -ItemType Directory -Force .\backup | Out-Null
Copy-Item .\prisma\db\custom.db .\backup\custom-$(Get-Date -Format yyyyMMdd-HHmmss).db
```

**Linux source install:**

```bash
mkdir -p backup
cp prisma/db/custom.db backup/custom-$(date +%Y%m%d-%H%M%S).db
```

**Docker:**

```bash
docker compose stop
mkdir -p backup
cp data/custom.db backup/custom-$(date +%Y%m%d-%H%M%S).db
docker compose start
```

### Update dari GitHub

Buat backup terlebih dahulu, kemudian:

```bash
git pull
npm ci
npm run db:generate
npm run db:push
npm run build
```

Restart proses aplikasi, container Docker, atau service systemd setelah update.

---

## Troubleshooting

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| `npm ci` gagal | Node/npm terlalu lama atau lockfile tidak cocok | Gunakan Node 20.9+; hapus `node_modules` lalu jalankan `npm ci` kembali. |
| Port `20128` sudah dipakai | Instance lain masih berjalan | Ganti `PORT` atau hentikan proses yang menggunakan port tersebut. |
| Login production gagal | Password/secret belum memenuhi aturan | Set `AUTH_SECRET`, password minimal 12 karakter, dan jangan gunakan `123456`. |
| Provider `401`/`403` | API key provider salah atau tidak memiliki izin | Periksa account API key dan base URL pada dashboard. |
| `/v1/models` kosong | Belum ada model pada profile aktif | Tambah model dan aktifkan routing profile. |
| Circuit breaker terbuka | Provider gagal berulang kali | Periksa provider logs, quota, API key, dan koneksi sebelum mengubah konfigurasi. |
| Vibe Coding tidak bisa menyimpan file | Workspace belum dipilih atau path mencoba keluar | Pilih workspace; gunakan path relatif seperti `src/file.ts`. |
| GitHub add-on `404` | Repo salah atau token tidak dapat melihat repo private | Periksa format `owner/repository` dan akses token. |
| Notion add-on `403`/`404` | Page belum di-share ke integration atau page ID salah | Share page ke integration dan periksa page ID. |
| SQLite `database is locked` | Ada beberapa proses tulis atau backup dilakukan saat aktif | Hentikan instance lain; lakukan backup saat service berhenti. |

### Cek log

**Source install:** baca output terminal yang menjalankan `npm run dev` atau `npm run start`.

**Docker:**

```bash
docker compose logs -f
```

**systemd:**

```bash
journalctl -u zrouter -f
```

---

## Batasan keamanan dan lisensi

Z.ROUTER cocok untuk local/self-hosted deployment, tetapi perhatikan hal berikut sebelum deployment internet-facing:

- Provider API key tersimpan dalam SQLite; lindungi file database dan backup dengan izin filesystem yang ketat.
- Batasi dashboard dan endpoint administratif dengan autentikasi production, VPN, private reverse proxy, atau firewall.
- Local Vibe workspace dibatasi secara server-side, tetapi user OS yang menjalankan Z.ROUTER tetap harus diberi permission minimum yang diperlukan.
- SQLite direkomendasikan untuk satu instance lokal. Jangan menjalankan beberapa instance yang menulis database yang sama tanpa desain concurrency yang jelas.
- Beberapa visualisasi dashboard merupakan estimasi atau data operasional terbatas; jangan menganggapnya sebagai observability production penuh tanpa verifikasi tambahan.

### License

Z.ROUTER dirilis di bawah [MIT License](./LICENSE). Lisensi ini mengizinkan penggunaan, penyalinan, modifikasi, distribusi, sublicensing, dan penjualan perangkat lunak dengan syarat pemberitahuan hak cipta dan teks lisensi tetap disertakan. Kontributor wajib mempertahankan pemberitahuan pihak ketiga dan mematuhi lisensi dependency maupun upstream yang berlaku.

## Upstream compatibility

Z.ROUTER adalah UI + engine fork dari [decolua/9router](https://github.com/decolua/9router). Struktur inti diupayakan tetap mudah dibandingkan dengan upstream.

## Referensi

[1] [Node.js Downloads](https://nodejs.org/en/download)
[2] [Git Downloads](https://git-scm.com/downloads)
[3] [Docker — Get Docker](https://docs.docker.com/get-started/get-docker/)
[4] [GitHub REST API — Releases](https://docs.github.com/en/rest/releases/releases)

# Z.ROUTER

> **Self-hosted AI gateway dan control plane Vibe Coding** untuk menghubungkan Cursor, Claude Code, Codex, Cline, Copilot, dan klien kompatibel lain ke provider AI pilihan Anda.

[![CI](https://github.com/mikcyber/zrouter/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mikcyber/zrouter/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Z.ROUTER menyediakan gateway API kompatibel OpenAI/Anthropic, dashboard NOC lokal, routing profile dan fallback, pencatatan request dan biaya, serta fondasi Vibe Coding yang membatasi operasi file pada workspace proyek yang dipilih.

> **Status distribusi saat ini:** paket global **[`@mikcyber/zrouter@0.3.0`](https://www.npmjs.com/package/@mikcyber/zrouter)** tersedia untuk Windows dan Linux. Untuk instalasi pemula, gunakan `npm install -g @mikcyber/zrouter`, lalu jalankan `zrouter`.

> **Untuk pemilik rilis:** workflow publikasi npm dan checklist Trusted Publisher tersedia di [`docs/npm-release-owner.md`](docs/npm-release-owner.md). Konfigurasikan Trusted Publisher sebelum rilis tag berikutnya agar provenance dapat dibuat dari GitHub Actions.

> **Baru pertama kali?** Pilih **satu** metode instalasi di bawah, bukan semuanya. **Global npm install** adalah pilihan termudah untuk penggunaan lokal; launcher menyiapkan konfigurasi loopback-only dan menyediakan menu untuk membuka Web UI otomatis. **Source install** cocok bila Anda ingin mengubah source code. **Docker Compose** cocok untuk instance yang lebih terisolasi atau tetap menyala. Setelah aplikasi berjalan, buka `http://localhost:20128` dan lanjutkan ke [Login dan konfigurasi pertama](#login-dan-konfigurasi-pertama).

## Daftar isi

- [Yang Anda dapatkan](#yang-anda-dapatkan)
- [Tampilan aplikasi](#tampilan-aplikasi)
- [Pilih satu cara instalasi](#pilih-satu-cara-instalasi)
- [Instalasi cepat global npm](#instalasi-cepat-global-npm)
- [Instalasi Windows](#instalasi-windows)
- [Instalasi Linux](#instalasi-linux)
- [Instalasi Docker](#instalasi-docker)
- [Login dan konfigurasi pertama](#login-dan-konfigurasi-pertama)
- [Hubungkan klien AI](#hubungkan-klien-ai)
- [Vibe Coding dan keamanan aksi](#vibe-coding-dan-keamanan-aksi)
- [Environment variables](#environment-variables)
- [Update, backup, dan production](#update-backup-dan-production)
- [Troubleshooting](#troubleshooting)
- [Status fitur dan batasan](#status-fitur-dan-batasan)
- [Lisensi](#lisensi)

## Yang Anda dapatkan

| Kemampuan | Keterangan |
|---|---|
| **AI gateway lokal** | Endpoint utama kompatibel OpenAI berada pada `http://localhost:20128/v1`. |
| **Multi-provider routing** | Kelola provider, akun, model, profile, fallback, dan load balancing dari dashboard. |
| **Dashboard NOC** | Pantau routing, request, traces, biaya, provider/model health, dan pengaturan gateway. |
| **SQLite lokal** | Satu instance lokal tidak membutuhkan server database eksternal. |
| **Vibe Coding** | Daftarkan folder proyek, identifikasi toolchain, lihat SDK Doctor, dan gunakan task/action yang terkontrol. |
| **Approval-gated actions** | Action Console hanya menjalankan action catalog yang telah ditentukan dan disetujui; bukan perintah shell bebas dari UI/chat. |
| **Add-on konteks** | Fondasi GitHub Context, Notion read-only, catatan proyek, graph, dan bot-admin allowlist tersedia di dashboard. |

## Tampilan aplikasi

### Login lokal

![Halaman login Z.ROUTER](docs/images/login.png)

Halaman login melindungi pengaturan provider, profile routing, dan gateway. Pada peluncuran production lokal pertama melalui launcher, `admin / 123456` hanya dapat dipakai pada loopback lokal. Ganti password dari Settings sebelum mengaktifkan akses jaringan.

### Dashboard NOC

![Dashboard NOC Z.ROUTER](docs/images/dashboard.png)

Dashboard menyatukan ringkasan routing, cost intelligence, provider/model health, observability, dan akses ke fitur Vibe Coding dalam satu antarmuka lokal.

> Screenshot dibuat dari instance demo lokal tanpa API key provider, data akun pengguna, atau session bot. Nilai kosong pada dashboard adalah kondisi normal sebelum provider dikonfigurasi.

## Pilih satu cara instalasi

| Jika tujuan Anda | Pilihan yang disarankan | Yang perlu dipasang terlebih dahulu | Lanjut ke |
|---|---|---|---|
| Penggunaan lokal paling cepat di Windows/Linux | **Global npm install** | Node.js `20.9+`, npm | [Instalasi cepat global npm](#instalasi-cepat-global-npm) |
| Ingin mengubah source code di Windows atau Linux | **Source install** | Node.js `20.9+`, npm, Git | [Instalasi Windows](#instalasi-windows) atau [Linux](#instalasi-linux) |
| Menjalankan aplikasi dalam container atau pada server Linux | **Docker Compose** | Docker Desktop/Engine, Docker Compose, Git | [Instalasi Docker](#instalasi-docker) |

Semua contoh memakai port default **20128**. Buka dashboard dari mesin yang menjalankan server melalui `http://localhost:20128`. Paket global resmi saat ini adalah `@mikcyber/zrouter@0.3.0`.

### Pemeriksaan awal sebelum instalasi

Jalankan hanya pemeriksaan yang sesuai dengan metode pilihan Anda. Bila perintah menampilkan nomor versi, Anda siap lanjut. Bila perintah tidak ditemukan, pasang prasyaratnya terlebih dahulu lalu tutup dan buka ulang terminal.

| Metode | Perintah pemeriksaan |
|---|---|
| Global npm install | `node --version`, `npm --version` |
| Source install | `node --version`, `npm --version`, `git --version` |
| Docker Compose | `docker --version`, `docker compose version`, `git --version` |

Repository resmi: **https://github.com/mikcyber/zrouter**

## Instalasi cepat global npm

Metode ini adalah pilihan utama untuk pengguna Windows/Linux yang ingin memakai Z.ROUTER tanpa clone repository. Instal Node.js `20.9+`, lalu buka terminal biasa dan jalankan:

```bash
npm install -g @mikcyber/zrouter
zrouter
```

Pada peluncuran pertama, launcher membuat konfigurasi dan database lokal pada folder data user, lalu menampilkan menu production. Pilih **`1. Web UI (open in browser)`**; browser akan terbuka ke `http://localhost:20128`. Launcher tidak menjalankan `npm run dev`.

Untuk memperbarui instalasi global ke rilis terbaru, jalankan:

```bash
npm update -g @mikcyber/zrouter
```

Lalu jalankan kembali `zrouter`. Lihat [Login dan konfigurasi pertama](#login-dan-konfigurasi-pertama) untuk kredensial lokal awal dan kewajiban mengganti password sebelum membuka akses jaringan.

## Instalasi Windows

### 1. Instal prasyarat

Buka **PowerShell** sebagai user biasa. Jika `winget` tersedia, jalankan:

```powershell
winget install OpenJS.NodeJS.LTS
winget install Git.Git
```

Tutup lalu buka ulang PowerShell, lalu pastikan alat tersedia:

```powershell
node --version
npm --version
git --version
```

Node.js harus minimal `v20.9.0`.

### 2. Clone, instal, dan buka launcher production

Salin blok ini apa adanya:

```powershell
git clone https://github.com/mikcyber/zrouter.git zrouter
cd zrouter

npm ci
npm run launcher
```

Pada peluncuran pertama, launcher membuat konfigurasi dan database lokal, lalu menyiapkan standalone production runtime. Setelah menu muncul, pilih **`1. Web UI (open in browser)`**. Browser akan terbuka otomatis ke:

```text
http://localhost:20128
```

Gunakan pilihan **`4. Stop launcher-managed server`** untuk menghentikan server yang dijalankan dari menu, atau pilih **`5. Exit`** untuk menghentikan server tersebut dan keluar. Launcher ini tidak menjalankan `npm run dev`.

## Instalasi Linux

### 1. Instal prasyarat

Instal Node.js LTS, npm, dan Git dengan package manager distribusi Anda. Setelah itu, verifikasi:

```bash
node --version
npm --version
git --version
```

Node.js harus minimal `v20.9.0`.

### 2. Clone, instal, dan buka launcher production

Salin blok ini apa adanya:

```bash
git clone https://github.com/mikcyber/zrouter.git zrouter
cd zrouter

npm ci
npm run launcher
```

Pada peluncuran pertama, launcher membuat konfigurasi dan database lokal, lalu menyiapkan standalone production runtime. Setelah menu muncul, pilih **`1. Web UI (open in browser)`**. Browser akan terbuka otomatis ke `http://localhost:20128` pada komputer desktop. Jika server Linux tidak memiliki browser desktop, gunakan `npm run launcher -- start` untuk menjalankan server production di terminal lalu akses melalui SSH tunnel atau reverse proxy privat; jangan membuka dashboard admin langsung ke internet tanpa konfigurasi production dan boundary jaringan yang sesuai.

## Instalasi Docker

Docker Compose cocok untuk instance yang ingin dijalankan terus-menerus. Database SQLite akan disimpan pada folder host `./data`.

### 0. Pasang dan buka Docker

**Windows.** Instal [Docker Desktop](https://www.docker.com/products/docker-desktop/), lalu buka aplikasinya dan selesaikan permintaan aktivasi WSL 2 bila muncul. Setelah status Docker Desktop menunjukkan bahwa engine berjalan, buka PowerShell dan verifikasi:

```powershell
docker --version
docker compose version
git --version
```

**Linux.** Instal Docker Engine, Docker Compose plugin, dan Git sesuai distribusi Anda. Setelah itu verifikasi dengan perintah yang sama:

```bash
docker --version
docker compose version
git --version
```

### 1. Clone dan buat environment file

**Windows PowerShell**

```powershell
git clone https://github.com/mikcyber/zrouter.git zrouter
cd zrouter
Copy-Item .env.example .env
notepad .env
```

**Linux Bash**

```bash
git clone https://github.com/mikcyber/zrouter.git zrouter
cd zrouter
cp .env.example .env
nano .env
```

### 2. Wajib isi kredensial production

Sebelum menjalankan Docker, ganti nilai berikut di `.env` dengan nilai pribadi yang kuat:

```env
ADMIN_USERNAME=admin
INITIAL_PASSWORD=ganti-dengan-password-kuat-minimal-12-karakter
AUTH_SECRET=ganti-dengan-secret-acak-panjang-dan-unik
```

Jangan commit `.env`, password, API key, session bot, atau database. Aturan `.gitignore` dan `.dockerignore` sudah dirancang untuk mengabaikan material lokal tersebut, tetapi Anda tetap harus memeriksa `git status` sebelum commit.

Untuk instalasi Docker standar, cukup isi tiga nilai di atas. Docker Compose otomatis memakai mode production dan menyimpan database di folder `data/` pada komputer host. Jangan menyalin password atau `AUTH_SECRET` ke issue GitHub, chat publik, atau source repository.

### 3. Build dan mulai container

```bash
docker compose up -d --build
docker compose ps
```

Tunggu sekitar 20–60 detik saat build pertama. Status service dapat berubah dari `starting` menjadi `healthy`; periksa ulang dengan `docker compose ps` bila perlu. Jika service tidak berjalan atau statusnya tidak sehat, lihat log berikut:

```bash
docker compose logs -f
```

Tekan `Ctrl+C` untuk keluar dari tampilan log; container akan tetap berjalan di background. Setelah status sehat, buka `http://localhost:20128`. Untuk menghentikan container tanpa menghapus data:

```bash
docker compose down
```

## Login dan konfigurasi pertama

### Login pertama melalui launcher production

Untuk source install yang dijalankan dengan `npm run launcher`, konfigurasi local-first menggunakan mode production dan hanya bind ke `127.0.0.1`. Pada login pertama, gunakan:

| Field | Nilai awal lokal |
|---|---|
| Username | `admin` |
| Password | `123456` |

> Default ini hanya diizinkan sementara untuk instance launcher yang hanya dapat diakses dari komputer lokal. Ganti password dari Settings sebelum mengaktifkan akses jaringan. Docker dan deployment production non-loopback tetap mengharuskan `ADMIN_USERNAME`, `INITIAL_PASSWORD`, serta `AUTH_SECRET` yang kuat.

### Tambahkan provider, account, dan model

Setelah login, buka **Providers** atau **Settings**, kemudian tambahkan provider dan API key yang Anda miliki. Gunakan tipe provider yang sesuai: endpoint gaya OpenAI/OpenRouter/DeepSeek/Groq/Together memakai `openai-compatible`, Anthropic memakai `anthropic-compatible`, dan ZAI memakai `zai`.

Setelah provider dibuat, tambahkan account dan model, lalu susun model tersebut ke routing profile atau fallback chain. Gateway dapat menyala tanpa provider, tetapi request chat tidak akan menghasilkan respons sampai provider dan model tersedia.

### Uji gateway

Setelah mengonfigurasi provider dan model, uji endpoint model.

**PowerShell**

```powershell
Invoke-WebRequest http://localhost:20128/v1/models
```

**Linux Bash**

```bash
curl http://localhost:20128/v1/models
```

Respons JSON menandakan endpoint gateway dapat dijangkau. Daftar model bergantung pada model yang telah Anda daftarkan di dashboard.

## Hubungkan klien AI

Gunakan base URL berikut pada klien yang mendukung endpoint OpenAI-compatible:

```text
http://localhost:20128/v1
```

| Klien | Konfigurasi umum |
|---|---|
| Cursor, Cline, Continue, dan klien OpenAI-compatible | Atur Base URL ke `http://localhost:20128/v1`, lalu pilih model yang Anda kelola pada Z.ROUTER. |
| Claude Code | Gunakan endpoint/provider yang sesuai dengan metode konfigurasi Claude Code Anda, lalu pilih model yang dirutekan oleh Z.ROUTER. |
| Aplikasi internal | Arahkan SDK OpenAI-compatible ke `http://localhost:20128/v1`. |

Untuk request manual, sesuaikan URL dan autentikasi dengan provider/profile yang telah Anda konfigurasi. Jangan menaruh API key provider di frontend browser atau repository.

## Vibe Coding dan keamanan aksi

### Workspace lokal yang dibatasi

Daftarkan satu folder proyek melalui tampilan **Vibe Coding**. Z.ROUTER menyimpan root workspace yang dipilih dan operasi file dijaga agar hanya berada di dalam folder tersebut. Jangan memilih folder home, root disk, atau lokasi yang berisi data sensitif sebagai workspace proyek.

Project Intelligence dapat mengenali beberapa tipe proyek, termasuk Node.js, Flutter, Android Gradle, .NET, React Native, Electron, Tauri, Python, Go, dan Rust. SDK Doctor menampilkan toolchain yang perlu tersedia pada mesin host sebelum action relevan dijalankan.

### Action Console

Action Console bukan terminal bebas. Hanya action ID dari catalog server yang dapat diminta, misalnya script Node yang telah terdaftar atau action toolchain tertentu. Payload approval memiliki hash dan masa berlaku 15 menit. Action yang berjalan dicatat sebagai `ApprovalRequest` dan `ActionRun`.

> Menjalankan script proyek tetap berarti menjalankan kode dari proyek tersebut dengan hak akses OS user. Tinjau project dan action sebelum menyetujui eksekusi. Proses aktif saat ini dikelola di memori dan tidak otomatis dipulihkan setelah restart.

### Bots dan remote VPS

UI allowlist WhatsApp/Telegram disediakan sebagai fondasi administrasi, tetapi worker Baileys atau Telegram eksternal belum aktif dalam rilis ini. Integrasi SSH workspace/VPS juga belum terintegrasi ke runtime produk. Jangan menganggap bot atau SSH deploy sudah siap hanya karena UI/struktur datanya tersedia.

## GitHub, Notion, dan catatan proyek

| Add-on | Konfigurasi | Batasan penting |
|---|---|---|
| GitHub Context | Isi `GITHUB_TOKEN` bila mengakses repository privat atau membutuhkan limit API lebih tinggi. | Simpan token hanya di `.env`, bukan browser atau Git. |
| Notion | Isi `NOTION_TOKEN`, lalu share halaman target ke integration dengan akses read-content. | Gunakan hanya token server-side. |
| Local Notes dan graph | Dikelola pada data aplikasi/workspace yang dipilih. | Pastikan workspace tetap berada di lokasi yang Anda kontrol. |

## Environment variables

Launcher source-install menyimpan konfigurasi produksi dan database secara lokal pada folder data user, sehingga tidak memerlukan file `.env` untuk menjalankan menu awal. File `.env` tetap dipakai untuk Docker serta konfigurasi lanjutan yang memang memerlukan environment variable.

| Variabel | Default | Kegunaan |
|---|---|---|
| `DATABASE_URL` | `file:./db/custom.db` | Lokasi database SQLite untuk source install. |
| `PORT` | `20128` | Port HTTP aplikasi. |
| `NODE_ENV` | `development` | Gunakan `production` untuk deployment. |
| `ADMIN_USERNAME` | `admin` | Username dashboard. |
| `INITIAL_PASSWORD` | kosong | Password dashboard; wajib dan kuat pada production. |
| `AUTH_SECRET` | kosong | Secret untuk session cookie; wajib pada production. |
| `GITHUB_TOKEN` | kosong | Opsional untuk GitHub privat atau limit API yang lebih tinggi. |
| `NOTION_TOKEN` | kosong | Opsional untuk add-on Notion read-only. |
| `NOTION_VERSION` | `2025-09-03` | Override versi API Notion bila diperlukan. |
| `UPDATE_REPOSITORY` | `mikcyber/zrouter` | Repository release untuk notifikasi update dashboard. Override bila memelihara fork sendiri. |
| `UPDATE_CHECK_ENABLED` | `true` | Set `false` untuk menonaktifkan pemeriksaan metadata release GitHub. |
| `BOT_TRANSPORTS_ENABLED` | `false` | Harus tetap `false` sampai worker bot dan lifecycle keamanan tersedia. |

### Ganti port

Untuk menjalankan server production pada port lain tanpa menu browser, gunakan perintah berikut.

**PowerShell**

```powershell
npm run launcher -- start --port 20129
```

**Linux Bash**

```bash
npm run launcher -- start --port 20129
```

Untuk Docker, ubah `PORT` di `.env`, lalu jalankan kembali `docker compose up -d`.

## Update, backup, dan production

### Notifikasi update GitHub

Instalasi resmi memeriksa metadata release stabil dari `mikcyber/zrouter` secara read-only saat dashboard digunakan. Tidak ada code download, instalasi, atau eksekusi otomatis. Set `UPDATE_CHECK_ENABLED=false` jika instance tidak boleh membuat pemeriksaan GitHub keluar.

### Update source install

Buat backup terlebih dahulu, lalu jalankan:

```bash
git pull --ff-only origin main
npm ci
npm run build
npm run launcher
```

Setelah update, launcher akan menggunakan production runtime yang telah dibangun kembali. Jangan menggunakan `git pull` tanpa memeriksa perubahan lokal Anda.

### Lokasi data dan backup

| Metode | Lokasi database | Backup minimum |
|---|---|---|
| Source install melalui launcher | Folder data user Z.ROUTER (`%LOCALAPPDATA%\ZROUTER` pada Windows atau `~/.local/state/zrouter` pada Linux) | Salin database dan konfigurasi hanya saat aplikasi dihentikan; simpan backup secara terenkripsi. |
| Docker | `./data/` pada host | Salin folder `data/` atau volume yang digunakan. |

Simpan backup di lokasi terenkripsi dan akses-terbatas. Uji prosedur restore sebelum mengandalkannya untuk data penting.

### Production dasar

Untuk production, gunakan `NODE_ENV=production`, password kuat, `AUTH_SECRET` unik, backup terjadwal, serta reverse proxy/TLS yang dikelola dengan benar. Bind dashboard pada jaringan privat atau gunakan VPN/SSO/reverse proxy dengan autentikasi yang sesuai. Jangan mengekspos dashboard administrator langsung ke internet publik tanpa kontrol akses tambahan.

## Troubleshooting

| Gejala | Pemeriksaan dan solusi |
|---|---|
| `node` atau `npm` tidak ditemukan | Tutup/buka terminal setelah instalasi Node.js, lalu cek `node --version`. |
| `docker` atau `docker compose` tidak ditemukan | Instal dan buka Docker Desktop pada Windows, atau instal Docker Engine beserta Compose plugin pada Linux. Jalankan ulang pemeriksaan awal setelahnya. |
| Docker Desktop tidak mau mulai | Pastikan virtualisasi aktif dan ikuti permintaan Docker Desktop untuk mengaktifkan WSL 2. Restart komputer bila instalernya meminta. |
| Port `20128` sudah dipakai | Hentikan aplikasi lain yang memakai port tersebut atau jalankan `npm run launcher -- start --port 20129`. |
| Launcher mengatakan runtime belum tersedia | Jalankan `npm ci` dari root repository, lalu ulangi `npm run launcher`. Launcher akan membuat production build pada peluncuran pertama. |
| Login pertama melalui launcher gagal | Pastikan akses dilakukan dari `http://localhost:20128`. Gunakan `admin / 123456` hanya untuk login lokal pertama, lalu segera ganti password dari Settings. |
| Database/Prisma error | Jalankan kembali `npm run launcher`; pada peluncuran awal, launcher akan menyiapkan Prisma dan database lokal. |
| Dashboard kosong | Tambahkan provider, account, model, dan profile. Nilai nol/blank normal sebelum ada traffic. |
| Docker tidak mulai | Jalankan `docker compose logs -f`, lalu pastikan `ADMIN_USERNAME`, `INITIAL_PASSWORD`, dan `AUTH_SECRET` telah diisi di `.env`. |
| Provider gagal merespons | Periksa API key, base URL provider, model ID, serta profile/fallback chain pada dashboard. |

Untuk memeriksa source install, gunakan menu **Server status** dan **Show log location**, atau baca file log yang ditampilkan launcher. Untuk Docker, gunakan:

```bash
docker compose logs -f
```

## Status fitur dan batasan

| Area | Status saat ini |
|---|---|
| Source install Windows/Linux | Didukung melalui launcher terminal production; Web UI dapat dibuka otomatis dari menu. |
| Docker Compose | Didukung; kredensial production diwajibkan melalui `.env`. |
| Paket npm global | Tersedia sebagai [`@mikcyber/zrouter@0.3.0`](https://www.npmjs.com/package/@mikcyber/zrouter); instal dengan `npm install -g @mikcyber/zrouter`, lalu jalankan `zrouter`. |
| Action Console | Tersedia dengan catalog server dan approval-gate; bukan shell bebas. |
| Worker WhatsApp/Telegram | Belum diaktifkan; UI/allowlist adalah fondasi administrasi. |
| SSH workspace/VPS | Belum terintegrasi ke runtime produk. |
| Recovery action setelah restart | Proses aktif dikelola di memori; recovery durable belum tersedia. |

## Kontribusi dan quality checks

Sebelum mengirim perubahan, jalankan pemeriksaan berikut dari root project:

```bash
npm ci
npm run db:generate
npm run lint
npx tsc --noEmit
```

Jika mengubah schema Prisma, jalankan juga `npm run db:push` hanya pada database development yang aman. Jangan commit `.env`, database, logs, session bot, private key, atau folder workspace lokal. Lihat `AGENTS.md` sebelum mengubah material Developer Profile yang dilindungi.

## Lisensi

Z.ROUTER didistribusikan dengan lisensi [MIT](LICENSE). Source publik dapat di-fork dan dimodifikasi oleh pemilik fork sesuai lisensi. Peringatan integritas Developer Profile adalah mekanisme tamper warning, bukan pembatasan absolut terhadap fork.

## Referensi

- [Repository GitHub Z.ROUTER](https://github.com/mikcyber/zrouter)
- [Node.js Downloads](https://nodejs.org/en/download)
- [Git Downloads](https://git-scm.com/downloads)
- [Docker Get Started](https://docs.docker.com/get-started/)
- [GitHub Releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)

# Rilis npm untuk pemilik Z.ROUTER

Dokumen ini hanya untuk pemilik repository yang akan menerbitkan `@mikcyber/zrouter`. Pengguna biasa tidak perlu menjalankan langkah ini. Sampai paket benar-benar tersedia di registry npm, jalur yang didukung tetap source launcher dan Docker Compose.

## Model rilis yang dipakai

Rilis berikutnya dipicu hanya ketika tag Git dengan bentuk `vX.Y.Z` atau `vX.Y.Z-beta.N` didorong ke repository resmi `mikcyber/zrouter`. Workflow `publish-npm.yml` menjalankan ulang instalasi terkunci, Prisma generate, test, ESLint, TypeScript, dan packaging sebelum dapat memanggil `npm publish` terhadap folder staging `dist/npm`.

> Workflow menggunakan GitHub-hosted runner, Node 24, serta OIDC Trusted Publishing. Ia tidak menerima atau menyimpan token npm jangka panjang di repository, log CI, atau chat.

## Setup satu kali oleh pemilik

| Lokasi | Tindakan pemilik | Nilai yang dipakai |
|---|---|---|
| npmjs.com | Pastikan scope milik Anda adalah `@mikcyber` dan paket target adalah `@mikcyber/zrouter`. | Scope: `@mikcyber`; package: `zrouter` |
| npm package settings | Tambahkan **Trusted Publisher** bertipe **GitHub Actions**. | Owner: `mikcyber`; repository: `zrouter`; workflow: `publish-npm.yml`; allowed action: `npm publish` |
| GitHub repository settings | Buat environment `npm-production`, aktifkan required reviewer, lalu batasi deployment hanya pada tag rilis yang disetujui. | Environment: `npm-production` |
| npm package settings | Setelah Trusted Publisher berhasil diuji, pilih kebijakan yang mewajibkan 2FA dan melarang publish dengan token tradisional bila tersedia. | Mengurangi risiko token jangka panjang |

Paket awal `@mikcyber/zrouter@0.3.0` telah dipublikasikan langsung dari sesi npm pemilik dengan 2FA. Karena provenance hanya didukung dari provider CI cloud, bootstrap lokal memakai override satu kali `--provenance=false`. Sebelum tag rilis berikutnya dibuat, pasang Trusted Publisher di package settings agar workflow GitHub-hosted dapat menerbitkan dengan provenance. Jangan pernah mengirim token, OTP, atau password npm melalui chat.

## Urutan rilis stabil yang aman

1. Pastikan CI `main` hijau, Trusted Publisher untuk `publish-npm.yml` aktif, dan hasil `npm pack --dry-run` telah ditinjau.
2. Pemilik menyetujui versi final, misalnya `0.3.0`, perubahan dokumentasi pengguna, dan tag `v0.3.0`.
3. Perbarui versi package dan lockfile dalam commit terpisah yang disetujui, lalu tunggu CI hijau lagi.
4. Buat dan push tag yang **persis** sama dengan versi package. Workflow menolak tag yang tidak cocok.
5. Setujui deployment environment `npm-production` di GitHub setelah meninjau ulang log quality gate.
6. Verifikasi `npm view @mikcyber/zrouter version`, lalu uji `npm install -g @mikcyber/zrouter` pada terminal bersih.
7. Baru sesudah registry terverifikasi, ganti warning README dan tampilkan perintah global sebagai jalur utama pemula.

## Perintah pengguna setelah rilis resmi

Setelah langkah rilis di atas selesai dan registry sudah terverifikasi, pengguna Windows/Linux dapat memakai:

```bash
npm install -g @mikcyber/zrouter
zrouter
```

Launcher akan membuat konfigurasi lokal loopback-only pada pemakaian pertama dan membuka menu Web UI. Pengguna harus mengganti password default sebelum membuka akses jaringan.

## Referensi

- [Trusted publishing for npm packages](https://docs.npmjs.com/trusted-publishers/)
- [Generating provenance statements](https://docs.npmjs.com/generating-provenance-statements/)
- [About GitHub deployment environments](https://docs.github.com/actions/managing-workflow-runs/reviewing-deployments)

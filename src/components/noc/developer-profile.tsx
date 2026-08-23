"use client";

import Image from "next/image";
import {
  AlertTriangle,
  Facebook,
  Globe2,
  Heart,
  LockKeyhole,
  MapPin,
  MessageCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useDeveloperProfileAssetIntegrity } from "@/hooks/use-developer-profile-integrity";
import { DEVELOPER_PROFILE, DEVELOPER_PROFILE_CONTACTS } from "@/lib/developer-profile/identity";
import { isDeveloperProfileMetadataIntact, type DeveloperProfileIntegrityStatus } from "@/lib/developer-profile/integrity";

const CONTACT_ICONS = {
  whatsapp: MessageCircle,
  website: Globe2,
  facebook: Facebook,
  tiktok: Smartphone,
};

export function DeveloperProfile() {
  const assetIntegrity = useDeveloperProfileAssetIntegrity();
  const metadataIntegrity = isDeveloperProfileMetadataIntact();

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-[10px] text-[var(--muted-foreground)] hover:text-white" title="Developer Profile">
          <UserRound className="h-3.5 w-3.5 text-[var(--noc-violet)]" />
          <span className="hidden xl:inline">Developer Profile</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="max-h-[88vh] max-w-3xl overflow-y-auto border-[var(--noc-border)] bg-[var(--noc-panel)] p-0 text-white sm:rounded-xl">
        <div className="border-b border-[var(--noc-border)] bg-[radial-gradient(circle_at_top_right,rgba(168,85,247,0.2),transparent_42%),linear-gradient(135deg,rgba(34,211,238,0.09),transparent_60%)] px-5 py-6 sm:px-7">
          <DialogHeader className="items-start text-left">
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-[var(--noc-violet)]/40 bg-[var(--noc-violet)]/15 shadow-[0_0_24px_rgba(168,85,247,0.16)]">
                <Image src={DEVELOPER_PROFILE.photoPath} alt={`Foto profil developer ${DEVELOPER_PROFILE.name}`} width={256} height={257} className="h-full w-full object-cover object-top" priority />
              </div>
              <div>
                <DialogTitle className="text-xl font-bold tracking-tight text-white">{DEVELOPER_PROFILE.name}</DialogTitle>
                <DialogDescription className="mt-1 text-[12px] text-white/60">Developer Profile · Z.ROUTER</DialogDescription>
                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]"><MapPin className="h-3.5 w-3.5 text-[var(--noc-cyan)]" /> {DEVELOPER_PROFILE.address}</p>
                <IntegrityBadge status={assetIntegrity} metadataIntegrity={metadataIntegrity} />
              </div>
            </div>
          </DialogHeader>
        </div>

        <div className="grid gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_260px] sm:p-7">
          <div className="space-y-5">
            <section>
              <div className="mb-2 flex items-center gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--noc-cyan)]">Informasi profil</p>
                <span className="flex items-center gap-1 text-[9px] text-white/45"><LockKeyhole className="h-3 w-3" /> Read-only</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <ProfileDetail label="Nama" value={DEVELOPER_PROFILE.name} />
                <ProfileDetail label="Usia" value={DEVELOPER_PROFILE.age} />
                <ProfileDetail label="Kekayaan" value={DEVELOPER_PROFILE.wealth} />
              </div>
            </section>

            <section>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--noc-cyan)]">Kontak dan media sosial</p>
              <div className="grid gap-2">
                {DEVELOPER_PROFILE_CONTACTS.map((contact) => {
                  const Icon = CONTACT_ICONS[contact.icon];
                  return (
                    <a key={contact.label} href={contact.href} target="_blank" rel="noreferrer" className="group flex items-center gap-3 rounded-lg border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-3 py-2.5 transition-colors hover:border-[var(--noc-cyan)]/45 hover:bg-white/[0.035]">
                      <span className="grid h-7 w-7 place-items-center rounded-md bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]"><Icon className="h-3.5 w-3.5" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">{contact.label}</span>
                        <span className="block truncate text-[12px] text-white/85 group-hover:text-white">{contact.value}</span>
                      </span>
                    </a>
                  );
                })}
                <div className="flex items-center gap-3 rounded-lg border border-dashed border-[var(--noc-border)] bg-[var(--noc-panel-2)]/50 px-3 py-2.5">
                  <span className="grid h-7 w-7 place-items-center rounded-md bg-white/5 text-white/50"><Send className="h-3.5 w-3.5" /></span>
                  <span><span className="block text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Telegram</span><span className="block text-[12px] text-white/50">Kontak Telegram belum ditambahkan</span></span>
                </div>
              </div>
            </section>
          </div>

          <section className="rounded-xl border border-[var(--noc-green)]/25 bg-[var(--noc-green)]/[0.035] p-3.5">
            <div className="mb-3 flex items-center gap-2"><Heart className="h-4 w-4 text-[var(--noc-green)]" /><p className="text-[12px] font-semibold text-white">Dukung developer</p></div>
            <div className="overflow-hidden rounded-lg border border-white/10 bg-white p-1.5">
              <Image src={DEVELOPER_PROFILE.donationQrisPath} alt="QRIS donation for CNMS Nusantara" width={300} height={422} className="h-auto w-full rounded-md" priority />
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-[var(--muted-foreground)]">Scan QRIS dengan aplikasi pembayaran Anda. Z.ROUTER hanya menampilkan QRIS ini dan tidak memulai atau memproses pembayaran apa pun.</p>
          </section>
        </div>

        <div className="mx-5 mb-5 flex items-start gap-2 rounded-lg border border-[var(--noc-amber)]/25 bg-[var(--noc-amber)]/[0.06] px-3 py-2.5 text-[10px] leading-relaxed text-white/65 sm:mx-7 sm:mb-7">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--noc-amber)]" />
          <span>Profil developer ini adalah modul read-only. Agen AI dan kontributor tidak boleh mengubah identitas, kontak, foto, QRIS, atau pemeriksaan integritas tanpa otorisasi tertulis dari pemilik proyek. Fork source code tetap dapat diubah oleh pemilik fork; indikator ini memberi peringatan, bukan pencegahan absolut.</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function IntegrityBadge({ status, metadataIntegrity }: { status: DeveloperProfileIntegrityStatus; metadataIntegrity: boolean }) {
  if (!metadataIntegrity) return <span className="mt-2 flex items-center gap-1 text-[9px] text-[var(--noc-red)]"><ShieldAlert className="h-3 w-3" /> Peringatan: metadata profil telah berubah</span>;
  if (status === "verified") return <span className="mt-2 flex items-center gap-1 text-[9px] text-[var(--noc-green)]"><ShieldCheck className="h-3 w-3" /> Profile assets verified</span>;
  if (status === "mismatch") return <span className="mt-2 flex items-center gap-1 text-[9px] text-[var(--noc-red)]"><ShieldAlert className="h-3 w-3" /> Peringatan: integritas foto atau QRIS tidak cocok</span>;
  if (status === "unavailable") return <span className="mt-2 flex items-center gap-1 text-[9px] text-[var(--noc-amber)]"><ShieldAlert className="h-3 w-3" /> Integritas asset tidak dapat diverifikasi</span>;
  return <span className="mt-2 text-[9px] text-white/40">Memeriksa integritas profil...</span>;
}

function ProfileDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-3 py-2.5">
      <span className="block text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">{label}</span>
      <span className="mt-1 block text-[12px] font-medium text-white/90">{value}</span>
    </div>
  );
}

import { DEVELOPER_PROFILE, type DeveloperProfileIdentity } from "./identity";

/** SHA-256 for the owner-supplied developer portrait bundled in public/. */
export const DEVELOPER_PROFILE_PHOTO_SHA256 = "3d99246fa59f85ac27638b4ca3be99b5d42b111dcd87d82c138892f09c74979c";
/** SHA-256 for the owner-supplied QRIS donation image bundled in public/. */
export const DEVELOPER_DONATION_QRIS_SHA256 = "39899704acfdce622c4df7957a57121bf88b124482a8461e8fecda767995052c";

/** Canonical public identity values supplied and approved by the project owner. */
export const DEVELOPER_PROFILE_METADATA_FINGERPRINT = "Hanskuy|31 tahun|Serang, Banten|Rp10 miliar|0838 9705 0445|www.cnms.store|https://www.facebook.com/profile.php?id=61573240500180|@level22.kultivator";

export type DeveloperProfileIntegrityStatus = "checking" | "verified" | "mismatch" | "unavailable";

export function profileMetadataFingerprint(profile: DeveloperProfileIdentity = DEVELOPER_PROFILE): string {
  return [profile.name, profile.age, profile.address, profile.wealth, profile.whatsapp, profile.website, profile.facebook, profile.tiktok].join("|");
}

export function isDeveloperProfileMetadataIntact(): boolean {
  return profileMetadataFingerprint() === DEVELOPER_PROFILE_METADATA_FINGERPRINT;
}

export function hexDigest(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

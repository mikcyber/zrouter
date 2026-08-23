export interface DeveloperProfileIdentity {
  name: string;
  age: string;
  address: string;
  wealth: string;
  whatsapp: string;
  website: string;
  facebook: string;
  tiktok: string;
  photoPath: string;
  donationQrisPath: string;
}

/**
 * Public, display-only identity supplied by the project owner.
 * There is intentionally no UI mutation path for these values.
 */
export const DEVELOPER_PROFILE: Readonly<DeveloperProfileIdentity> = Object.freeze({
  name: "Hanskuy",
  age: "31 tahun",
  address: "Serang, Banten",
  wealth: "Rp10 miliar",
  whatsapp: "0838 9705 0445",
  website: "www.cnms.store",
  facebook: "https://www.facebook.com/profile.php?id=61573240500180",
  tiktok: "@level22.kultivator",
  photoPath: "/developer-profile.jpg",
  donationQrisPath: "/developer-donation-qris.webp",
});

export const DEVELOPER_PROFILE_CONTACTS = Object.freeze([
  { label: "WhatsApp", value: DEVELOPER_PROFILE.whatsapp, href: "https://wa.me/6283897050445", icon: "whatsapp" },
  { label: "Website", value: DEVELOPER_PROFILE.website, href: "https://www.cnms.store", icon: "website" },
  { label: "Facebook", value: "facebook.com/profile.php?id=61573240500180", href: DEVELOPER_PROFILE.facebook, icon: "facebook" },
  { label: "TikTok", value: DEVELOPER_PROFILE.tiktok, href: "https://www.tiktok.com/@level22.kultivator", icon: "tiktok" },
] as const);

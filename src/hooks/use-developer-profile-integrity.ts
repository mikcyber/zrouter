"use client";

import { useEffect, useState } from "react";
import { DEVELOPER_PROFILE } from "@/lib/developer-profile/identity";
import {
  DEVELOPER_DONATION_QRIS_SHA256,
  DEVELOPER_PROFILE_PHOTO_SHA256,
  hexDigest,
  type DeveloperProfileIntegrityStatus,
} from "@/lib/developer-profile/integrity";

async function assetMatches(path: string, expectedHash: string): Promise<boolean> {
  const response = await fetch(`${path}?integrity=1`, { cache: "no-store" });
  if (!response.ok || !globalThis.crypto?.subtle) throw new Error("Asset integrity check unavailable");
  const digest = await globalThis.crypto.subtle.digest("SHA-256", await response.arrayBuffer());
  return hexDigest(digest) === expectedHash;
}

/** Verifies the developer portrait and QRIS files without exposing any edit operation. */
export function useDeveloperProfileAssetIntegrity(): DeveloperProfileIntegrityStatus {
  const [status, setStatus] = useState<DeveloperProfileIntegrityStatus>("checking");

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const [photoMatches, qrisMatches] = await Promise.all([
            assetMatches(DEVELOPER_PROFILE.photoPath, DEVELOPER_PROFILE_PHOTO_SHA256),
            assetMatches(DEVELOPER_PROFILE.donationQrisPath, DEVELOPER_DONATION_QRIS_SHA256),
          ]);
          if (!cancelled) setStatus(photoMatches && qrisMatches ? "verified" : "mismatch");
        } catch {
          if (!cancelled) setStatus("unavailable");
        }
      })();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  return status;
}

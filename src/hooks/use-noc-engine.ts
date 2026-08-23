"use client";

import { useEffect } from "react";
import { useNoc } from "@/lib/noc/store";
import { useGatewayData } from "./use-gateway-data";

/** Drives the NOC engine: clock tick (mock fallback) + real gateway data polling. */
export function useNocEngine() {
  const tick = useNoc((s) => s.tick);
  const pushTraffic = useNoc((s) => s.pushTraffic);
  const fluctuateProviders = useNoc((s) => s.fluctuateProviders);

  // Real data polling (replaces mock when data arrives)
  useGatewayData();

  useEffect(() => {
    // Mock fallback timers — auto-disable once liveData is true (handlers check the flag)
    const t1 = setInterval(tick, 1200);
    const t2 = setInterval(pushTraffic, 3200);
    const t3 = setInterval(fluctuateProviders, 4200);
    return () => {
      clearInterval(t1);
      clearInterval(t2);
      clearInterval(t3);
    };
  }, [tick, pushTraffic, fluctuateProviders]);
}

"use client";

import { create } from "zustand";
import { PROFILES, type ClientNode, type ModelNode, type ProviderHealth, type TrafficEvent } from "./mock-data";

export interface PersistedProfile {
  id: string;
  name: string;
  description: string;
  mode: string;
  chain: string[];
  chainModels: { id: string; name: string; providerName: string | null }[];
  active: boolean;
}

interface NocState {
  online: boolean;
  autopilot: boolean;
  activeProfile: string;
  activeView: string;
  requests: number;
  tokens: number;
  savedPct: number | null;
  cost: number;
  successPct: number;
  rpm: number;
  cacheHitPct: number;
  traffic: TrafficEvent[];
  providers: ProviderHealth[];
  models: ModelNode[];
  clients: ClientNode[];
  profiles: PersistedProfile[];
  selectedModelId: string | null;
  selectedRequestId: string | null;
  paletteOpen: boolean;
  clock: string;
  liveData: boolean;

  toggleAutopilot: () => void;
  setProfile: (id: string) => void;
  setView: (id: string) => void;
  setPaletteOpen: (v: boolean) => void;
  setSelectedModel: (id: string | null) => void;
  setSelectedRequestId: (id: string | null) => void;
  setLiveStats: (v: {
    requests: number;
    tokens: number;
    savedPct: number | null;
    cost: number;
    successPct: number;
    rpm: number;
    cacheHitPct: number;
    clock: string;
  }) => void;
  setTraffic: (events: TrafficEvent[]) => void;
  setProviders: (providers: ProviderHealth[]) => void;
  setModels: (models: ModelNode[]) => void;
  setClients: (clients: ClientNode[]) => void;
  setProfiles: (profiles: PersistedProfile[]) => void;
  tick: () => void;
  pushTraffic: () => void;
  fluctuateProviders: () => void;
}

export const useNoc = create<NocState>((set) => ({
  online: false,
  autopilot: false,
  activeProfile: "",
  activeView: "dashboard",
  requests: 0,
  tokens: 0,
  savedPct: null,
  cost: 0,
  successPct: 100,
  rpm: 0,
  cacheHitPct: 0,
  traffic: [],
  providers: [],
  models: [],
  clients: [],
  profiles: [],
  selectedModelId: null,
  selectedRequestId: null,
  paletteOpen: false,
  clock: "",
  liveData: false,

  toggleAutopilot: () => set((s) => ({ autopilot: !s.autopilot })),
  setProfile: (id) => set({ activeProfile: id }),
  setView: (id) => set({ activeView: id }),
  setPaletteOpen: (v) => set({ paletteOpen: v }),
  setSelectedModel: (id) => set({ selectedModelId: id }),
  setSelectedRequestId: (id) => set({ selectedRequestId: id }),

  setLiveStats: (v) =>
    set({
      requests: v.requests,
      tokens: v.tokens,
      savedPct: v.savedPct,
      cost: v.cost,
      successPct: v.successPct,
      rpm: v.rpm,
      cacheHitPct: v.cacheHitPct,
      clock: v.clock,
      online: true,
      liveData: true,
    }),
  setTraffic: (events) => set({ traffic: events, liveData: true }),
  setProviders: (providers) => set({ providers, liveData: true }),
  setModels: (models) => set({ models, liveData: true }),
  setClients: (clients) => set({ clients, liveData: true }),
  setProfiles: (profiles) => {
    const active = profiles.find((profile) => profile.active);
    set({ profiles, activeProfile: active?.id ?? "", liveData: true });
  },

  // The dashboard clock is local; all counters and records must come from the API.
  tick: () => set({ clock: new Date().toTimeString().slice(0, 8) }),

  // Retained as no-op actions for compatibility with existing controls. They must
  // never manufacture request or provider data in production.
  pushTraffic: () => set({}),
  fluctuateProviders: () => set({}),
}));

export { PROFILES };

"use client";

import { LayoutDashboard } from "lucide-react";
import { StatCards } from "@/components/noc/stat-cards";
import { RoutingMap } from "@/components/noc/routing-map";
import { ProviderHealth } from "@/components/noc/provider-health";
import { ModelHealth } from "@/components/noc/model-health";
import { LiveTraffic } from "@/components/noc/live-traffic";
import { CostIntelligence } from "@/components/noc/cost-intelligence";
import { AutopilotStrip } from "@/components/noc/autopilot-strip";
import { ViewHeader } from "./view-header";

export function DashboardView() {
  return (
    <div className="space-y-3">
      <ViewHeader
        icon={LayoutDashboard}
        title="Dashboard"
        subtitle="AI Gateway control center — live overview of all routing, providers, and cost"
        badge={{ text: "LIVE", tone: "red" }}
      />
      <AutopilotStrip />
      <StatCards />
      <section className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <RoutingMap />
        </div>
        <div className="grid gap-3">
          <CostIntelligence />
        </div>
      </section>
      <section className="grid gap-3 lg:grid-cols-3">
        <ProviderHealth />
        <ModelHealth />
        <LiveTraffic />
      </section>
    </div>
  );
}

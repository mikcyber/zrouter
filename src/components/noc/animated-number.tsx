"use client";

import { useEffect, useRef, useState } from "react";

interface AnimatedNumberProps {
  value: number;
  duration?: number;
  decimals?: number;
  format?: "number" | "compact" | "currency";
  className?: string;
}

function formatValue(value: number, format: AnimatedNumberProps["format"], decimals: number) {
  if (format === "currency") return `$${value.toFixed(decimals)}`;
  if (format === "compact") {
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
    if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
    return `${Math.round(value)}`;
  }
  // Force en-US locale so server and client produce identical strings (avoids hydration mismatch).
  return value.toLocaleString("en-US", { maximumFractionDigits: decimals });
}

export function AnimatedNumber({
  value,
  duration = 800,
  decimals = 0,
  format = "number",
  className,
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const from = fromRef.current;
    const to = value;
    const start = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + (to - from) * eased;
      setDisplay(current);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        fromRef.current = to;
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [value, duration]);

  return <span className={className}>{formatValue(display, format, decimals)}</span>;
}

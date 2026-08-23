import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "@xyflow/react/dist/style.css";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Z.ROUTER — AI Coding Gateway & Intelligence Platform",
  description:
    "Self-hosted AI coding gateway. Route Cursor / Claude Code / Codex to any AI model with smart fallback, load balancing, vibe coding, and a NOC control center.",
  keywords: [
    "Z.ROUTER",
    "AI Gateway",
    "LLM Router",
    "Vibe Coding",
    "Claude",
    "Codex",
    "Cursor",
    "AI Control Center",
  ],
  authors: [{ name: "Z.ROUTER" }],
  icons: {
    icon: "/logo.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}

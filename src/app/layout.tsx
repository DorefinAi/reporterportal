import type { Metadata, Viewport } from "next";
import { Anek_Devanagari, Geist, Newsreader } from "next/font/google";
import "./globals.css";
import AppShell from "@/components/AppShell";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Hindi stories: Anek Devanagari for Hindi and Latin body text, Newsreader (the serif the 1st India News site uses) for headings.
const devanagari = Anek_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari", "latin"],
  weight: ["400", "500", "600", "700"],
});

const headline = Newsreader({
  variable: "--font-headline",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: "First Reporter - Reporter App",
  description: "Reporter portal for 1st India News: send story text to the office and get the slug for FTP.",
  manifest: "/manifest.json",
  icons: { icon: "/brand/logo.png", apple: "/brand/logo.png" },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "First Reporter",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f8f5ef",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${devanagari.variable} ${headline.variable} h-full`}>
      <body className="min-h-dvh bg-background text-foreground">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}

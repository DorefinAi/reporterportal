import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A static site (Cloudflare Pages): everything runs in the browser and talks only to Supabase.
  output: "export",
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* ffmpeg-static is a binary that Next's tracing does not pick up by itself;
     only the markets audio cron needs it (Appel's loudness, lib/luidheid.ts). */
  serverExternalPackages: ["ffmpeg-static"],
  outputFileTracingIncludes: {
    "/api/cron/markte-oudio": ["./node_modules/ffmpeg-static/ffmpeg"],
  },
  experimental: {
    /* Klient-kas vir dinamiese blaaie: oortjie-spring op /markte hergebruik
       'n onlangse render (30s) i.p.v. 'n volle bediener-rondrit elke klik. */
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  turbopack: {
    root: __dirname,
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "substackcdn.com" },
      { protocol: "https", hostname: "cdn.substack.com" },
      { protocol: "https", hostname: "*.s3.amazonaws.com" },
      {
        protocol: "https",
        hostname: "mstrumkcyfikbddfmjti.supabase.co",
        pathname: "/storage/v1/object/public/winkel-fotos/**",
      },
    ],
  },
};

export default nextConfig;

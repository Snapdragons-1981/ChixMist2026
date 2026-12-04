import type { NextConfig } from "next";

// NEXT_PUBLIC_* values are baked into the site at build time, so a build without
// them would deploy a broken site. Fail early with a clear message instead.
if (process.argv.includes("build") && process.env.NEXT_PUBLIC_DEMO_MODE !== "1") {
  const missing = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"].filter(
    (k) => !process.env[k] && !(k.endsWith("ANON_KEY") && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  );
  if (missing.length) {
    throw new Error(
      `Missing environment variable(s): ${missing.join(", ")}. ` +
        "Add them in .env.local (local) or Vercel -> Project -> Settings -> Environment Variables, then redeploy.",
    );
  }
}

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

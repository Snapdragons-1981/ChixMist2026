export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
/** Local preview with sample data and no login. Never set this on Vercel. */
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "1";

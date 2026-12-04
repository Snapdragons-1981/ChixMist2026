"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEMO_MODE, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";
import { demoClient } from "@/lib/demo";

let client: SupabaseClient | null = null;

export function supabaseBrowser(): SupabaseClient {
  if (!client) {
    client = DEMO_MODE
      ? (demoClient() as unknown as SupabaseClient)
      : createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return client;
}

import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

export const runtime = "nodejs";

// Admin-only: create a login for a driver/operator/admin.
export async function POST(req: NextRequest) {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (me?.role !== "admin") return NextResponse.json({ error: "Admins only" }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as Record<string, string | undefined>;
  const email = body.email?.trim();
  const password = body.password ?? "";
  const role = ["admin", "operator", "driver"].includes(body.role ?? "") ? body.role! : "driver";
  if (!email || password.length < 8) {
    return NextResponse.json({ error: "Email and a password of at least 8 characters are required" }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: body.full_name ?? "" },
    app_metadata: { role },
  });
  if (error || !data.user) return NextResponse.json({ error: error?.message ?? "Could not create user" }, { status: 400 });

  await admin
    .from("profiles")
    .update({
      full_name: body.full_name || null,
      role,
      employee_id: body.employee_id || null,
      contact_number: body.contact_number || null,
    })
    .eq("id", data.user.id);

  return NextResponse.json({ id: data.user.id });
}

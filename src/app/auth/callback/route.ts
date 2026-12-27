import { NextResponse, type NextRequest } from "next/server";
import { serverSupabase } from "@/lib/supabase/server";

/**
 * Where the links in our emails arrive (supabase/templates). They carry a
 * token, so they also work on a different device from the one that asked.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");

  if (tokenHash && (type === "signup" || type === "recovery")) {
    const supabase = await serverSupabase();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    // Fixed destinations, so a crafted link cannot lead to another site.
    if (!error) return NextResponse.redirect(new URL(type === "recovery" ? "/new-password" : "/", request.url));
  }
  return NextResponse.redirect(new URL("/sign-in?link=invalid", request.url));
}

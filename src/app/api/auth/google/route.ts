import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      `${origin}/login?error=google_not_configured`
    );
  }

  const redirectUri = `${origin}/api/auth/google/callback`;

  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", clientId);
  googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("prompt", "select_account");

  // Classroom sign-in passes along which role a NEW account should get
  if (url.searchParams.get("next") === "classroom") {
    const role = url.searchParams.get("role") === "teacher" ? "teacher" : "student";
    googleAuthUrl.searchParams.set("state", `classroom:${role}`);
  }

  return NextResponse.redirect(googleAuthUrl.toString());
}

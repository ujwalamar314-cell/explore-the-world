import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const storedState = request.cookies.get("etw_oauth_state")?.value;

  if (!code || !state || !storedState || state !== storedState) {
    return NextResponse.redirect(
      new URL("/profile?error=oauth_state_mismatch", request.url)
    );
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
  const redirectUri = `${request.nextUrl.origin}/api/auth/google/callback`;

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(
        new URL("/profile?error=token_exchange_failed", request.url)
      );
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return NextResponse.redirect(
        new URL("/profile?error=missing_access_token", request.url)
      );
    }

    const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!userRes.ok) {
      return NextResponse.redirect(
        new URL("/profile?error=userinfo_failed", request.url)
      );
    }

    const profile = (await userRes.json()) as {
      name?: string;
      email?: string;
    };

    if (!profile.email) {
      return NextResponse.redirect(
        new URL("/profile?error=missing_email", request.url)
      );
    }

    const sessionToken = createSessionToken({
      name: profile.name?.trim() || profile.email.split("@")[0],
      email: profile.email.trim().toLowerCase(),
    });

    const res = NextResponse.redirect(new URL("/profile", request.url));
    res.cookies.delete("etw_oauth_state");
    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 14, // 14 days
    });
    return res;
  } catch {
    return NextResponse.redirect(
      new URL("/profile?error=oauth_error", request.url)
    );
  }
}

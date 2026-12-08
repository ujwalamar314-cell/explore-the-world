import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionUser,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  const googleConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
  return NextResponse.json({ user, googleConfigured });
}

// Local dev preview sign-in fallback when Google OAuth keys are not yet configured
export async function POST(request: NextRequest) {
  const googleConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
  if (googleConfigured) {
    return NextResponse.json(
      { ok: false, error: "Use Google Sign-In." },
      { status: 400 }
    );
  }

  try {
    const body = (await request.json()) as { name?: string; email?: string };
    const name = (body.name ?? "").trim();
    const email = (body.email ?? "").trim().toLowerCase();

    if (!name || !email || !email.includes("@")) {
      return NextResponse.json(
        { ok: false, error: "Valid name and email are required." },
        { status: 400 }
      );
    }

    const token = createSessionToken({ name, email });
    const res = NextResponse.json({ ok: true, user: { name, email } });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
    });
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid sign-in request." },
      { status: 400 }
    );
  }
}

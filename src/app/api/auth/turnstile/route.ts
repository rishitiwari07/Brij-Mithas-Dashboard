import { NextResponse } from "next/server";
import {
  TURNSTILE_FAILED_MESSAGE,
  TURNSTILE_UNAVAILABLE_MESSAGE,
  verifyTurnstile,
} from "@/lib/security/turnstile";

/**
 * Server-side Turnstile check for the login screen. The client renders the
 * widget, posts the token here, and only a `ok: true` lets it request an OTP —
 * the secret never leaves this route.
 */
export async function POST(request: Request) {
  let token: string | null = null;
  try {
    const body = (await request.json()) as { token?: unknown };
    token = typeof body?.token === "string" ? body.token : null;
  } catch {
    token = null;
  }

  const remoteIp =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null;

  const gate = await verifyTurnstile(token, remoteIp);

  if (!gate.ok) {
    return NextResponse.json(
      {
        ok: false,
        error:
          gate.reason === "unavailable" ? TURNSTILE_UNAVAILABLE_MESSAGE : TURNSTILE_FAILED_MESSAGE,
      },
      { status: gate.reason === "unavailable" ? 503 : 403 },
    );
  }

  return NextResponse.json({ ok: true });
}

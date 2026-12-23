import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, isHttpsRequest } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: isHttpsRequest(request),
  });
  return response;
}


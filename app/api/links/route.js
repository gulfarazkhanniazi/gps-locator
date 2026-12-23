import { NextResponse } from "next/server";
import { isRequestAuthenticated } from "@/lib/auth";
import { createLink, getDashboardData } from "@/lib/storage";

export const dynamic = "force-dynamic";

function getOrigin(request) {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost || request.headers.get("host");
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (host) {
    const proto = forwardedProto
      ? forwardedProto.split(",")[0].trim()
      : new URL(request.url).protocol.replace(":", "");
    return `${proto}://${host}`;
  }
  return new URL(request.url).origin;
}

export async function GET(request) {
  if (!isRequestAuthenticated(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { links } = await getDashboardData();
    return NextResponse.json({ links });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to load links." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  if (!isRequestAuthenticated(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body = {};
  try {
    const text = await request.text();
    if (text) {
      body = JSON.parse(text);
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 }
    );
  }

  try {
    const link = await createLink({ label: body?.label || "" });
    const origin = getOrigin(request);
    return NextResponse.json(
      {
        link: {
          ...link,
          submissionCount: 0,
          lastSubmissionAt: null,
        },
        sharePath: `/share/${link.token}`,
        shareUrl: `${origin}/share/${link.token}`,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to generate link." },
      { status: 500 }
    );
  }
}


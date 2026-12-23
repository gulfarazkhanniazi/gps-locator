import { NextResponse } from "next/server";
import { createLink, deleteLinkById, getDashboardData } from "@/lib/storage";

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

export async function GET() {
  try {
    const { links, storage } = await getDashboardData();
    return NextResponse.json({ links, storage });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to load links." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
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

export async function DELETE(request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const deleteSubmissions = searchParams.get("deleteSubmissions") === "true";

  if (!id) {
    return NextResponse.json(
      { error: "Link id is required." },
      { status: 400 }
    );
  }

  try {
    const result = await deleteLinkById(id, { deleteSubmissions });
    if (!result.deleted) {
      return NextResponse.json({ error: "Link not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to delete link." },
      { status: 500 }
    );
  }
}

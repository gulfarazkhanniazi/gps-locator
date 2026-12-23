import { NextResponse } from "next/server";
import {
  deleteSubmissionById,
  getDashboardData,
  importRecords,
  resetAllData,
} from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getDashboardData();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to load records." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON file or body." },
      { status: 400 }
    );
  }

  if (!body || (!Array.isArray(body.links) && !Array.isArray(body.submissions))) {
    return NextResponse.json(
      { error: "JSON must contain a links or submissions array." },
      { status: 400 }
    );
  }

  try {
    const imported = await importRecords(body);
    const data = await getDashboardData();
    return NextResponse.json({ ok: true, imported, ...data });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to import JSON records." },
      { status: 500 }
    );
  }
}

export async function DELETE(request) {
  const { searchParams } = new URL(request.url);
  const all = searchParams.get("all") === "true";
  const id = searchParams.get("id");

  try {
    if (all) {
      const result = await resetAllData();
      return NextResponse.json({ ok: true, reset: true, ...result });
    }

    if (!id) {
      return NextResponse.json(
        { error: "Provide ?id=<submissionId> or ?all=true." },
        { status: 400 }
      );
    }

    const result = await deleteSubmissionById(id);
    if (!result.deleted) {
      return NextResponse.json(
        { error: "Submission not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to delete record." },
      { status: 500 }
    );
  }
}

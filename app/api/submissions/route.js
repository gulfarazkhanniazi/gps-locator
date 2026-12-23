import { NextResponse } from "next/server";
import { getDashboardData } from "@/lib/storage";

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

import { NextResponse } from "next/server";
import { isRequestAuthenticated } from "@/lib/auth";
import { getDashboardData } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(request) {
  if (!isRequestAuthenticated(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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


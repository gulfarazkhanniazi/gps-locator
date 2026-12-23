import { NextResponse } from "next/server";
import { addSubmission, getLinkByToken } from "@/lib/storage";
import { parseUserAgent } from "@/lib/userAgent";

export const dynamic = "force-dynamic";

function isValidFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function optionalFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export async function GET(_request, context) {
  const { token } = await context.params;

  try {
    const link = await getLinkByToken(token);
    if (!link) {
      return NextResponse.json(
        { valid: false, error: "This location-sharing link was not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      valid: true,
      link: {
        token: link.token,
        label: link.label || "",
        createdAt: link.createdAt,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to verify link." },
      { status: 500 }
    );
  }
}

export async function POST(request, context) {
  const { token } = await context.params;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 }
    );
  }

  const {
    latitude,
    longitude,
    accuracy,
    altitude,
    altitudeAccuracy,
    heading,
    speed,
    timestamp,
    platform,
    screen,
    language,
    permissionGranted,
  } = body || {};

  if (permissionGranted !== true) {
    return NextResponse.json(
      { error: "Explicit browser location permission is required." },
      { status: 400 }
    );
  }

  if (
    !isValidFiniteNumber(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !isValidFiniteNumber(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    return NextResponse.json(
      { error: "Valid GPS latitude and longitude are required." },
      { status: 400 }
    );
  }

  if (!isValidFiniteNumber(accuracy) || accuracy < 0) {
    return NextResponse.json(
      { error: "Valid GPS accuracy in meters is required." },
      { status: 400 }
    );
  }

  const userAgent = request.headers.get("user-agent") || "";
  const parsedUa = parseUserAgent(userAgent);

  let clientTimestamp = null;
  if (typeof timestamp === "number" && Number.isFinite(timestamp)) {
    const d = new Date(timestamp);
    if (!Number.isNaN(d.getTime())) {
      clientTimestamp = d.toISOString();
    }
  } else if (typeof timestamp === "string") {
    const d = new Date(timestamp);
    if (!Number.isNaN(d.getTime())) {
      clientTimestamp = d.toISOString();
    }
  }

  try {
    const submission = await addSubmission(token, {
      latitude,
      longitude,
      accuracy,
      altitude: optionalFiniteNumber(altitude),
      altitudeAccuracy: optionalFiniteNumber(altitudeAccuracy),
      heading: optionalFiniteNumber(heading),
      speed: optionalFiniteNumber(speed),
      clientTimestamp,
      device: parsedUa.device,
      browser: parsedUa.browser,
      os: parsedUa.os,
      userAgent: userAgent.slice(0, 500),
      platform:
        typeof platform === "string" ? platform.trim().slice(0, 80) : null,
      screen: typeof screen === "string" ? screen.trim().slice(0, 40) : null,
      language:
        typeof language === "string" ? language.trim().slice(0, 40) : null,
    });

    if (!submission) {
      return NextResponse.json(
        { error: "This location-sharing link was not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        submission: {
          id: submission.id,
          latitude: submission.latitude,
          longitude: submission.longitude,
          accuracy: submission.accuracy,
          submittedAt: submission.submittedAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to save location." },
      { status: 500 }
    );
  }
}


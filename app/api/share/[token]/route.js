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

function optionalString(value, maxLen = 120) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function extractClientIp(request) {
  const candidates = [
    request.headers.get("cf-connecting-ip"),
    request.headers.get("x-vercel-forwarded-for"),
    request.headers.get("x-forwarded-for"),
    request.headers.get("x-real-ip"),
  ];

  for (const header of candidates) {
    if (!header) continue;
    const first = header.split(",")[0].trim();
    if (first) {
      return first.replace(/^::ffff:/i, "").slice(0, 100);
    }
  }
  return null;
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
    viewport,
    timezone,
    language,
    hardwareConcurrency,
    deviceMemory,
    maxTouchPoints,
    pixelRatio,
    connection,
    visitId,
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
  const ipAddress = extractClientIp(request);
  const acceptLanguage = optionalString(
    request.headers.get("accept-language"),
    120
  );
  const referer = optionalString(request.headers.get("referer"), 300);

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
      visitId: optionalString(visitId, 80),
      latitude,
      longitude,
      accuracy,
      altitude: optionalFiniteNumber(altitude),
      altitudeAccuracy: optionalFiniteNumber(altitudeAccuracy),
      heading: optionalFiniteNumber(heading),
      speed: optionalFiniteNumber(speed),
      clientTimestamp,
      ipAddress,
      device: parsedUa.device,
      browser: parsedUa.browser,
      os: parsedUa.os,
      userAgent: userAgent.slice(0, 500),
      platform: optionalString(platform, 80),
      screen: optionalString(screen, 40),
      viewport: optionalString(viewport, 40),
      timezone: optionalString(timezone, 80),
      language: optionalString(language, 40),
      acceptLanguage,
      referer,
      hardwareConcurrency: optionalFiniteNumber(hardwareConcurrency),
      deviceMemory: optionalFiniteNumber(deviceMemory),
      maxTouchPoints: optionalFiniteNumber(maxTouchPoints),
      pixelRatio: optionalFiniteNumber(pixelRatio),
      connection: optionalString(connection, 40),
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

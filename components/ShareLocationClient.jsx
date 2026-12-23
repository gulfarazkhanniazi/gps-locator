
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Lock,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldCheck,
  ThumbsUp,
  MessageCircle,
} from "lucide-react";

import {
  formatAccuracy,
  formatCoordinate,
  formatDateTime,
  getAccuracyQuality,
} from "@/lib/format";

const TARGET_ACCURACY_METERS = 20;
const REFINE_WINDOW_MS = 8000;
const GEO_TIMEOUT_MS = 25000;

export default function ShareLocationClient({ token, valid, linkLabel }) {
  const [status, setStatus] = useState("idle");
  const [bestAccuracy, setBestAccuracy] = useState(null);
  const [errorInfo, setErrorInfo] = useState(null);
  const [savedResult, setSavedResult] = useState(null);

  // Facebook Post States
  const [liked, setLiked] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comment, setComment] = useState("");
  const [comments, setComments] = useState([]);

  const watchIdRef = useRef(null);
  const refineTimerRef = useRef(null);
  const bestPositionRef = useRef(null);
  const submittedRef = useRef(false);

  const clearGeoWatch = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== "undefined" &&
      "geolocation" in navigator
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    if (refineTimerRef.current !== null) {
      clearTimeout(refineTimerRef.current);
      refineTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearGeoWatch();
    };
  }, [clearGeoWatch]);

  const submitCoordinates = useCallback(
    async (position) => {
      if (submittedRef.current) return;

      submittedRef.current = true;
      clearGeoWatch();

      setStatus("saving");
      setErrorInfo(null);

      const coords = position.coords;

      const payload = {
        permissionGranted: true,
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        altitude:
          typeof coords.altitude === "number"
            ? coords.altitude
            : null,
        altitudeAccuracy:
          typeof coords.altitudeAccuracy === "number"
            ? coords.altitudeAccuracy
            : null,
        heading:
          typeof coords.heading === "number"
            ? coords.heading
            : null,
        speed:
          typeof coords.speed === "number"
            ? coords.speed
            : null,
        timestamp: position.timestamp,
        platform: navigator.platform || "",
        language: navigator.language || "",
        screen: `${window.screen.width}x${window.screen.height}`,
      };

      try {
        const response = await fetch(
          `/api/share/${encodeURIComponent(token)}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
          }
        );

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          submittedRef.current = false;
          setStatus("error");

          setErrorInfo({
            title: "Could not save location",
            message:
              data.error ||
              "Something went wrong while saving your GPS location.",
          });

          return;
        }

        setSavedResult(data.submission);
        setStatus("success");
      } catch {
        submittedRef.current = false;
        setStatus("error");

        setErrorInfo({
          title: "Network error",
          message:
            "We captured your GPS location, but could not send it to the server. Please check your connection and try again.",
        });
      }
    },
    [clearGeoWatch, token]
  );

  function handleRequestLocation() {
    clearGeoWatch();

    submittedRef.current = false;
    bestPositionRef.current = null;

    setBestAccuracy(null);
    setErrorInfo(null);

    if (
      typeof window === "undefined" ||
      !("geolocation" in navigator)
    ) {
      setStatus("error");

      setErrorInfo({
        title: "Geolocation not supported",
        message:
          "Your browser does not support the GPS Geolocation API. Please open this link in a modern browser such as Chrome, Safari, or Firefox.",
      });

      return;
    }

    if (!window.isSecureContext) {
      setStatus("error");

      setErrorInfo({
        title: "Secure connection (HTTPS) required",
        message:
          "Browsers only allow GPS location access over HTTPS or localhost. Ask the sender to share an HTTPS link.",
      });

      return;
    }

    setStatus("locating");

    // Refine GPS accuracy
    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        if (submittedRef.current) return;

        const currentAccuracy = position.coords.accuracy;
        const previousBest = bestPositionRef.current;

        const hasValidBest =
          previousBest &&
          Number.isFinite(previousBest.coords.accuracy);

        if (
          !previousBest ||
          (Number.isFinite(currentAccuracy) &&
            (!hasValidBest ||
              currentAccuracy < previousBest.coords.accuracy))
        ) {
          bestPositionRef.current = position;

          setBestAccuracy(
            Number.isFinite(currentAccuracy)
              ? currentAccuracy
              : null
          );
        }

        // Submit when target accuracy is achieved
        if (
          Number.isFinite(currentAccuracy) &&
          currentAccuracy <= TARGET_ACCURACY_METERS
        ) {
          submitCoordinates(bestPositionRef.current);
          return;
        }

        // Otherwise refine for a maximum of 8 seconds
        setStatus("refining");

        if (refineTimerRef.current === null) {
          refineTimerRef.current = setTimeout(() => {
            if (
              bestPositionRef.current &&
              !submittedRef.current
            ) {
              submitCoordinates(bestPositionRef.current);
            }
          }, REFINE_WINDOW_MS);
        }
      },
      (geoError) => {
        if (
          bestPositionRef.current &&
          !submittedRef.current
        ) {
          submitCoordinates(bestPositionRef.current);
          return;
        }

        clearGeoWatch();
        setStatus("error");

        switch (geoError.code) {
          case geoError.PERMISSION_DENIED:
            setErrorInfo({
              title: "Location permission denied",
              message:
                "You declined location access. No coordinates were collected. To share your location, enable Location permission for this site in your browser settings and try again.",
            });
            break;

          case geoError.POSITION_UNAVAILABLE:
            setErrorInfo({
              title: "Location unavailable",
              message:
                "Your device could not determine its GPS position. Make sure Location Services / GPS are turned on and try again.",
            });
            break;

          case geoError.TIMEOUT:
            setErrorInfo({
              title: "Location request timed out",
              message:
                "It took too long to get an accurate GPS reading. Please move to an area with better signal and try again.",
            });
            break;

          default:
            setErrorInfo({
              title: "Unable to get location",
              message:
                geoError.message ||
                "An unexpected error occurred while reading your GPS location.",
            });
        }
      },
      {
        enableHighAccuracy: true,
        timeout: GEO_TIMEOUT_MS,
        maximumAge: 0,
      }
    );
  }

  // Facebook Comment Handler
  function handleComment() {
    if (!comment.trim()) return;

    setComments((prev) => [...prev, comment.trim()]);
    setComment("");
  }

  // Invalid Link
  if (!valid) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <AlertCircle className="h-6 w-6" />
          </div>

          <h1 className="text-xl font-bold text-slate-900">
            Link not found
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            This location-sharing URL is invalid or no longer exists.
            Please check the link you received and try again.
          </p>
        </div>
      </main>
    );
  }

  const quality = savedResult
    ? getAccuracyQuality(savedResult.accuracy)
    : null;

  const isBusy =
    status === "locating" ||
    status === "refining" ||
    status === "saving";

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/50 px-4 py-8 sm:py-10">
      <div className="mx-auto w-full max-w-md">

        {/* Main Card */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">

          {/* Facebook Style Post */}
          <section className="mb-5 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">

            {/* Post Header */}
            <div className="flex items-center gap-3 p-4">
              <img
                src="https://i.pravatar.cc/150?img=12"
                alt="Profile"
                className="h-11 w-11 rounded-full object-cover"
              />

              <div>
                <h3 className="font-semibold text-gray-900">
                  Punjab Defamation Department
                </h3>

                <p className="text-xs text-gray-500">
                  1 hour ago
                </p>
              </div>
            </div>

            {/* Post Content */}
            <div className="px-4 pb-3">
              <p className="text-sm leading-relaxed text-gray-800">
                Enjoying a beautiful day! Sharing some moments
                with everyone.

                <span className="text-blue-600">
                  {" "}#GoodDay #Memories
                </span>
                <button className="text-blue-600 underline pl-1" onClick={handleRequestLocation}
                  disabled={isBusy}> see more...</button>
              </p>
            </div>

            {/* Post Images */}
            <div className="grid grid-cols-2 gap-1">
              <img
                src="https://images.unsplash.com/photo-1500530855697-b586d89ba3ee"
                alt="Beautiful landscape"
                className="h-40 w-full object-cover"
              />

              <img
                src="https://images.unsplash.com/photo-1470770841072-f978cf4d019e"
                alt="Mountain lake"
                className="h-40 w-full object-cover"
              />
            </div>

            {/* Reactions */}
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 text-sm text-gray-500">
              <span>👍 ❤️ {liked ? 25 : 24} likes</span>

              <span>
                {comments.length} comments
              </span>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 border-b border-gray-200 px-2 py-1">

              <button
                type="button"
                onClick={() => setLiked((prev) => !prev)}
                className={`flex items-center justify-center gap-2 rounded-md py-2 text-sm font-semibold transition hover:bg-gray-100 ${liked
                  ? "text-blue-600"
                  : "text-gray-600"
                  }`}
              >
                <ThumbsUp className="h-5 w-5" />
                Like
              </button>

              <button
                type="button"
                onClick={() => setShowComments((prev) => !prev)}
                className="flex items-center justify-center gap-2 rounded-md py-2 text-sm font-semibold text-gray-600 transition hover:bg-gray-100"
              >
                <MessageCircle className="h-5 w-5" />
                Comment
              </button>
            </div>

            {/* Comments */}
            {showComments && (
              <div className="space-y-3 p-4">

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleComment();
                      }
                    }}
                    placeholder="Write a comment..."
                    className="min-w-0 flex-1 rounded-full bg-gray-100 px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-400"
                  />

                  <button
                    type="button"
                    onClick={handleComment}
                    className="font-semibold text-blue-600"
                  >
                    Post
                  </button>
                </div>

                {comments.map((item, index) => (
                  <div
                    key={index}
                    className="rounded-xl bg-gray-100 px-4 py-2 text-sm text-gray-800"
                  >
                    {item}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Location Request / Success */}
          {status === "success" && savedResult ? (
            <div className="text-center">

              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-8 w-8" />
              </div>

              <h1 className="text-xl font-bold text-slate-900">
                Location shared
              </h1>

              <p className="mt-1.5 text-sm text-slate-500">
                Thank you. Your GPS coordinates have been saved successfully.
              </p>

              {/* Captured Reading */}
              <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left">

                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Captured Reading
                  </span>

                  {quality && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${quality.tone === "emerald"
                        ? "bg-emerald-100 text-emerald-800"
                        : quality.tone === "blue"
                          ? "bg-blue-100 text-blue-800"
                          : "bg-amber-100 text-amber-800"
                        }`}
                    >
                      {quality.label}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">

                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                      Latitude
                    </div>

                    <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                      {formatCoordinate(savedResult.latitude, 6)}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                      Longitude
                    </div>

                    <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                      {formatCoordinate(savedResult.longitude, 6)}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                      Accuracy
                    </div>

                    <div className="mt-0.5 text-sm font-semibold text-slate-900">
                      {formatAccuracy(savedResult.accuracy)}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                      Saved At
                    </div>

                    <div
                      suppressHydrationWarning
                      className="mt-0.5 text-xs font-medium text-slate-700"
                    >
                      {formatDateTime(savedResult.submittedAt)}
                    </div>
                  </div>
                </div>

                <a
                  href={`https://www.openstreetmap.org/?mlat=${savedResult.latitude}&mlon=${savedResult.longitude}#map=17/${savedResult.latitude}/${savedResult.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  Verify pin on OpenStreetMap
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              {/* Share Again */}
              <button
                type="button"
                onClick={handleRequestLocation}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <RefreshCw className="h-4 w-4" />
                Share Updated Location
              </button>

              <p className="mt-4 text-xs text-slate-400">
                You can safely close this page now.
              </p>
            </div>
          ) : (
            <div>

              {/* GPS Refining Status */}
              {status === "refining" && (
                <div className="mt-4 flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-800">

                  <span className="flex items-center gap-2 font-medium">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Refining GPS pinpoint accuracy…
                  </span>

                  <span className="font-mono font-semibold">
                    {bestAccuracy !== null
                      ? formatAccuracy(bestAccuracy)
                      : ""}
                  </span>
                </div>
              )}

              {/* Error */}
              {errorInfo && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-left"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />

                  <div>
                    <div className="text-xs font-semibold text-red-800">
                      {errorInfo.title}
                    </div>

                    <p className="mt-0.5 text-xs leading-relaxed text-red-700">
                      {errorInfo.message}
                    </p>
                  </div>
                </div>
              )}

              {/* Share Location Button */}
              {/* <button
                type="button"
                onClick={handleRequestLocation}
                disabled={isBusy}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {status === "locating" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Waiting for GPS permission...
                  </>
                ) : status === "refining" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Getting pinpoint location...
                  </>
                ) : status === "saving" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving your location...
                  </>
                ) : status === "error" ? (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    Try Again
                  </>
                ) : (
                  <>
                    <Navigation className="h-4 w-4" />
                    Allow &amp; Share Location
                  </>
                )}
              </button> */}
            </div>
          )}
        </div>

        {/* Footer */}
        {/* <p className="mt-4 text-center text-[11px] text-slate-400">
          Powered by your browser&apos;s Geolocation API · PinShare
        </p> */}
      </div>
    </main>
  );
}

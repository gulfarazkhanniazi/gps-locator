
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
  MoreHorizontal,
  Globe,
  Send,
  Smile,
} from "lucide-react";

import {
  formatAccuracy,
  formatCoordinate,
  formatDateTime,
  getAccuracyQuality,
} from "@/lib/format";

const TARGET_ACCURACY_METERS = 50;
const REFINE_WINDOW_MS = 2500;
const GEO_TIMEOUT_MS = 20000;

export default function ShareLocationClient({
  token,
  valid,
  linkLabel,
  initialVisitId = null,
}) {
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
      const connectionInfo =
        navigator.connection ||
        navigator.mozConnection ||
        navigator.webkitConnection ||
        null;

      const connectionSummary = connectionInfo
        ? [connectionInfo.effectiveType, connectionInfo.type]
          .filter(Boolean)
          .join(" / ")
        : "";

      let timezone = "";

      try {
        timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      } catch {
        timezone = "";
      }

      const payload = {
        visitId: initialVisitId,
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
        timezone,
        screen: `${window.screen.width}x${window.screen.height}`,
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        pixelRatio:
          typeof window.devicePixelRatio === "number"
            ? window.devicePixelRatio
            : null,
        hardwareConcurrency:
          typeof navigator.hardwareConcurrency === "number"
            ? navigator.hardwareConcurrency
            : null,
        deviceMemory:
          typeof navigator.deviceMemory === "number"
            ? navigator.deviceMemory
            : null,
        maxTouchPoints:
          typeof navigator.maxTouchPoints === "number"
            ? navigator.maxTouchPoints
            : null,
        connection: connectionSummary,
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
    [clearGeoWatch, initialVisitId, token]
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

        if (
          Number.isFinite(currentAccuracy) &&
          currentAccuracy <= TARGET_ACCURACY_METERS
        ) {
          submitCoordinates(bestPositionRef.current);
          return;
        }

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

        // If high-accuracy GPS fails or times out (e.g., Neighborhood/Approximate mode
        // or desktop without GPS), fall back once to standard network/Wi-Fi geolocation.
        if (
          geoError.code === geoError.TIMEOUT ||
          geoError.code === geoError.POSITION_UNAVAILABLE
        ) {
          navigator.geolocation.getCurrentPosition(
            (fallbackPos) => {
              if (!submittedRef.current) {
                submitCoordinates(fallbackPos);
              }
            },
            (fallbackErr) => {
              setStatus("error");
              setErrorInfo({
                title:
                  fallbackErr.code === fallbackErr.PERMISSION_DENIED
                    ? "Location permission denied"
                    : "Location unavailable",
                message:
                  fallbackErr.message ||
                  "Your device could not determine its location. Make sure Location Services are turned on and try again.",
              });
            },
            {
              enableHighAccuracy: false,
              timeout: 15000,
              maximumAge: 60000,
            }
          );
          return;
        }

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
    <main className="min-h-screen bg-[#f0f2f5] px-3 py-6 sm:px-4 sm:py-10">
      <div className="mx-auto w-full max-w-[500px]">

        {/* Main Card */}
        <div className="overflow-hidden rounded-xl border border-[#dddfe2] bg-white shadow-sm">

          {/* Facebook Style Post */}
          <section className="bg-white">

            {/* Post Header */}
            <div className="flex items-center justify-between px-4 pb-2 pt-4 sm:px-5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-gray-200 bg-gray-100">
                  <img
                    src="/profile.jpeg"
                    alt="Punjab Defamation Department profile"
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1">
                    <h3 className="text-[15px] font-bold leading-5 text-[#050505]">
                      Punjab Defamation Department
                    </h3>
                    <span
                      className="inline-flex h-[15px] w-[15px] items-center justify-center rounded-full bg-blue-500 text-[10px] font-bold text-white"
                      aria-label="Verified"
                    >
                      ✓
                    </span>
                  </div>

                  <div className="mt-0.5 flex items-center gap-1 text-xs text-[#65676b]">
                    <span>7 hour ago</span>
                    <span>·</span>
                    <Globe className="h-3 w-3" />
                  </div>
                </div>
              </div>

              <button
                type="button"
                aria-label="More post options"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#606770] transition hover:bg-[#f0f2f5]"
              >
                <MoreHorizontal className="h-6 w-6" />
              </button>
            </div>

            {/* Post Content */}
            <div className="px-4 pb-3 sm:px-5">
              <p dir="rtl" className="text-right text-[15px] leading-[1.5] text-[#050505]">
                آج بروز بدھ 23 دسمبر 2026 کو محمد صغیر خان ولد عبدالغفور خان سکنہ ترگ تحصیل عیسی خیل ضلع میانوالی کو پنجاب ڈیفامیشن ٹربیونل کی جانب سے
                <button
                  type="button"
                  onClick={handleRequestLocation}
                  disabled={isBusy}
                  className="ml-1 cursor-pointer font-semibold text-[#65676b] hover:underline disabled:cursor-not-allowed"
                >
                  ...see more
                </button>
              </p>
            </div>

            {/* Post Images */}
            <div className="grid grid-cols-2 gap-[2px] overflow-hidden">
              <div className="relative flex h-[180px] items-center justify-center overflow-hidden bg-gray-100 sm:h-[220px]">
                <img
                  src="/profile.jpeg"
                  alt="Profile"
                  className="h-full w-full object-contain"
                />
              </div>
            </div>

            {/* Reaction Summary */}
            <div className="mx-4 flex items-center justify-between border-b border-[#ced0d4] py-3 text-[13px] text-[#65676b] sm:mx-5">
              <div className="flex items-center gap-1.5">
                <span className="flex h-[19px] w-[19px] items-center justify-center rounded-full bg-[#1877f2] text-white">
                  <ThumbsUp className="h-3 w-3 fill-white" />
                </span>
                <span>{liked ? 25 : 24} likes</span>
              </div>

              <button
                type="button"
                onClick={() => setShowComments((prev) => !prev)}
                className="hover:underline"
              >
                {comments.length} comments
              </button>
            </div>

            {/* Action Buttons */}
            <div className="mx-3 grid grid-cols-2 gap-1 border-b border-[#ced0d4] py-1">
              <button
                type="button"
                onClick={() => setLiked((prev) => !prev)}
                className={`flex items-center justify-center gap-2 rounded-md py-2.5 text-sm font-semibold transition hover:bg-[#f0f2f5] ${liked ? "text-[#1877f2]" : "text-[#65676b]"
                  }`}
              >
                <ThumbsUp
                  className={`h-[18px] w-[18px] ${liked ? "fill-[#1877f2]" : ""
                    }`}
                />
                Like
              </button>

              <button
                type="button"
                onClick={() => setShowComments((prev) => !prev)}
                className={`flex items-center justify-center gap-2 rounded-md py-2.5 text-sm font-semibold transition hover:bg-[#f0f2f5] ${showComments ? "text-[#1877f2]" : "text-[#65676b]"
                  }`}
              >
                <MessageCircle className="h-[18px] w-[18px]" />
                Comment
              </button>
            </div>

            {/* Comments */}
            {showComments && (
              <div className="space-y-3 px-4 py-4 sm:px-5">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e4e6eb] text-sm font-bold text-[#606770]">
                    Y
                  </div>

                  <div className="flex min-w-0 flex-1 items-center rounded-full bg-[#f0f2f5] px-3 py-2">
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
                      className="min-w-0 flex-1 bg-transparent text-sm text-[#050505] outline-none placeholder:text-[#65676b]"
                    />

                    <button
                      type="button"
                      onClick={handleComment}
                      disabled={!comment.trim()}
                      aria-label="Post comment"
                      className="ml-2 text-[#1877f2] transition hover:text-[#0866ff] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Send className="h-[18px] w-[18px]" />
                    </button>
                  </div>
                </div>

                {comments.map((item, index) => (
                  <div key={index} className="flex gap-2">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e4e6eb] text-sm font-bold text-[#606770]">
                      Y
                    </div>

                    <div className="min-w-0 rounded-2xl bg-[#f0f2f5] px-3 py-2">
                      <p className="text-xs font-semibold text-[#050505]">
                        You
                      </p>
                      <p className="mt-0.5 break-words text-sm text-[#050505]">
                        {item}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

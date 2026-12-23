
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
        </div>
      </div>
    </main>
  );
}

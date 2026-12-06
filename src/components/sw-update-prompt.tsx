"use client";

import { useEffect, useState } from "react";

/**
 * 1. Deletes the service worker's old copies of API answers ("apis" cache),
 *    left in browsers from before /api/ caching was turned off.
 * 2. When a new release takes over (the service worker changes), offers a
 *    reload, so people stop running the previous version of the app.
 */
export function SwUpdatePrompt() {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("caches" in window) window.caches.delete("apis").catch(() => {});
    if (!("serviceWorker" in navigator)) return;
    // Only a change of an existing controller is an update; the first install is not.
    const hadController = Boolean(navigator.serviceWorker.controller);
    const onChange = () => {
      if (hadController) setUpdateReady(true);
    };
    navigator.serviceWorker.addEventListener("controllerchange", onChange);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onChange);
  }, []);

  if (!updateReady) return null;
  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-gray-900 px-4 py-3 text-sm text-white shadow-lg"
    >
      <span>A new version is available.</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="rounded-md bg-white px-3 py-1 font-medium text-gray-900 hover:bg-gray-100"
      >
        Reload
      </button>
    </div>
  );
}
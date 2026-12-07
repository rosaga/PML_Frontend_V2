"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "loginAttempts";
const MAX_ATTEMPTS = 5;
const LOCKOUT_DURATION = 5 * 60 * 1000;
const emptyAttempts = () => ({ failedAttempts: 0, lockedUntil: 0 });

export default function useLoginAttempts() {
  const attemptsRef = useRef(emptyAttempts());
  const storageAvailableRef = useRef(true);
  const [attempts, setAttempts] = useState(emptyAttempts);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [isReady, setIsReady] = useState(false);

  const readAttempts = useCallback(() => {
    let saved = attemptsRef.current;
    try {
      if (storageAvailableRef.current) {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        saved = stored ? JSON.parse(stored) : emptyAttempts();
      }
    } catch {
      // Keep the in-memory limit when browser storage is unavailable.
    }

    if (!saved || !Number.isInteger(saved.failedAttempts) || saved.failedAttempts < 0 ||
        saved.failedAttempts > MAX_ATTEMPTS || !Number.isFinite(saved.lockedUntil) ||
        saved.lockedUntil < 0 || (saved.failedAttempts === MAX_ATTEMPTS ? saved.lockedUntil === 0 : saved.lockedUntil !== 0) ||
        (saved.lockedUntil > 0 && saved.lockedUntil <= Date.now())) {
      return emptyAttempts();
    }

    return saved;
  }, []);

  const syncAttempts = useCallback((next) => {
    attemptsRef.current = next;
    setAttempts(next);
    setSecondsRemaining(Math.max(0, Math.ceil((next.lockedUntil - Date.now()) / 1000)));
  }, []);

  const saveAttempts = useCallback((next) => {
    syncAttempts(next);
    if (!storageAvailableRef.current) return;
    try {
      if (next.failedAttempts === 0) window.localStorage.removeItem(STORAGE_KEY);
      else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      storageAvailableRef.current = false;
      // The current page still enforces the limit without persistent storage.
    }
  }, [syncAttempts]);

  useEffect(() => {
    const refresh = () => syncAttempts(readAttempts());
    const onStorage = (event) => {
      if (event.key === STORAGE_KEY || event.key === null) refresh();
    };

    refresh();
    setIsReady(true);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
    };
  }, [readAttempts, syncAttempts]);

  useEffect(() => {
    if (!attempts.lockedUntil) return;

    const refresh = () => {
      const next = readAttempts();
      if (next.failedAttempts === 0) saveAttempts(next);
      else syncAttempts(next);
    };
    refresh();
    const timer = window.setInterval(refresh, 1000);
    return () => window.clearInterval(timer);
  }, [attempts.lockedUntil, readAttempts, saveAttempts, syncAttempts]);

  const canAttempt = () => {
    const current = readAttempts();
    syncAttempts(current);
    return isReady && current.lockedUntil <= Date.now();
  };

  const recordFailure = () => {
    const current = readAttempts();
    if (current.lockedUntil > Date.now()) {
      syncAttempts(current);
      return;
    }

    const failedAttempts = current.failedAttempts + 1;
    saveAttempts({
      failedAttempts,
      lockedUntil: failedAttempts >= MAX_ATTEMPTS ? Date.now() + LOCKOUT_DURATION : 0,
    });
  };

  return {
    isReady,
    isLocked: secondsRemaining > 0,
    secondsRemaining,
    remainingAttempts: MAX_ATTEMPTS - attempts.failedAttempts,
    hasFailedAttempts: attempts.failedAttempts > 0,
    canAttempt,
    recordFailure,
    resetAttempts: () => saveAttempts(emptyAttempts()),
  };
}

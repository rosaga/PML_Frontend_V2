"use client";

import { useCallback, useEffect, useState } from "react";
import { getContactNames, getHistory } from "./history-api";

export function useHistory<T>(connectionId: string, path: string, pollMs = 0) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>({ key: "" });
  const key = `${connectionId}${path}`;

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    const load = async () => {
      try {
        if (document.visibilityState === "hidden" && timer !== undefined) return;
        const data = await getHistory<T>(connectionId, path, AbortSignal.any([controller.signal, AbortSignal.timeout(25000)]));
        if (!controller.signal.aborted) setResult({ key, data });
      } catch (reason) {
        if (!controller.signal.aborted) {
          const error = reason instanceof Error ? reason.message : "Could not load WhatsApp history.";
          setResult((current) => ({ ...(current.key === key ? current : { key }), error }));
        }
      } finally {
        if (pollMs && !controller.signal.aborted) timer = window.setTimeout(load, pollMs);
      }
    };
    void load();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [connectionId, path, key, pollMs, revision]);

  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  return {
    data: result.key === key ? result.data : undefined,
    error: result.key === key ? result.error : undefined,
    refresh,
  };
}

export function useContactNames(organizationId: string, peers: string[]) {
  const peerKey = Array.from(new Set(peers)).sort().join(",");
  const key = `${organizationId}:${peerKey}`;
  const [result, setResult] = useState<{ key: string; names: Record<string, string> }>({ key: "", names: {} });
  useEffect(() => {
    if (!peerKey) return;
    const controller = new AbortController();
    getContactNames(organizationId, peerKey.split(","), controller.signal)
      .then((names) => { if (!controller.signal.aborted) setResult({ key, names }); })
      .catch(() => {});
    return () => controller.abort();
  }, [organizationId, peerKey, key]);
  return result.key === key ? result.names : {};
}

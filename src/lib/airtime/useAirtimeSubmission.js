"use client";

import { useEffect, useRef, useState } from "react";
import { startSessionProcess } from "@/utils/auth";
import { getActiveOrganizationId } from "./organization";

export function useAirtimeSubmission(orgId) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const inFlight = useRef(false);
  const completed = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const submit = async (operation, confirmation) => {
    const current = () => mounted.current && getActiveOrganizationId() === orgId;
    if (inFlight.current || completed.current || !current()) return;
    inFlight.current = true;
    setPending(true);
    setError("");
    const finish = startSessionProcess();
    try {
      await operation();
      completed.current = true;
      if (current()) setSuccess(confirmation);
    } catch (failure) {
      if (current()) setError(failure.message || "The result could not be confirmed. Check airtime history before submitting again.");
    } finally {
      finish();
      inFlight.current = false;
      if (current()) setPending(false);
    }
  };
  return { pending, error, success, submit };
}

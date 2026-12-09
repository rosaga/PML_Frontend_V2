"use client";

import { createContext, Fragment, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { getToken, hasRole } from "./auth";
import { removeLegacyWhatsAppCaches, WHATSAPP_ORGANIZATION_KEY } from "./organization-storage";
import { PeakAccountVerificationError, verifyPeakAccount } from "./peak-account";
import type { ApiConfig } from "./whatsapp-api";
import { toast } from "@/hooks/whatsapp/use-toast";
import { signOutUser } from "@/utils/auth";

const EMPTY_CONFIG: ApiConfig = { wabaId: "", phoneNumberId: "" };
const INACTIVITY_MS = 20 * 60 * 1000;

function getAccountId() {
  return (localStorage.getItem("selectedAccountId") || localStorage.getItem("orgId") || "").trim();
}

interface ConfigContextType {
  config: ApiConfig;
  isConfigured: boolean;
  isLoading: boolean;
  isVerifying: boolean;
  isSuperAdmin: boolean;
  organizationId: string;
  organizationExternalId: string;
  displayPhoneNumber: string;
  connectAccount: (id: string, switchAccount?: boolean) => Promise<boolean>;
  pmlTokenExpired: boolean;
  signalPmlUnauthorized: () => void;
  signOut: () => void;
}

const ConfigContext = createContext<ConfigContextType | undefined>(undefined);

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [organizationId, setOrganizationId] = useState("");
  const [account, setAccount] = useState<Awaited<ReturnType<typeof verifyPeakAccount>> | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [pmlTokenExpired, setPmlTokenExpired] = useState(false);
  const [sessionVersion, setSessionVersion] = useState(0);
  const lastActivityRef = useRef(Date.now());
  const verificationRef = useRef<AbortController>();
  const selectionRef = useRef<{ id: string; token: string }>();

  const signalPmlUnauthorized = useCallback(() => setPmlTokenExpired(true), []);

  const connectAccount = useCallback(async (id: string, switchAccount = false) => {
    const selectedId = id.trim();
    const token = getToken();
    if (!selectedId) return false;
    if (!token) {
      signalPmlUnauthorized();
      return false;
    }
    if (switchAccount ? !hasRole(token, "SuperAdmin") : selectedId !== selectionRef.current?.id) {
      return false;
    }

    verificationRef.current?.abort();
    const controller = new AbortController();
    verificationRef.current = controller;
    const baseAccountId = getAccountId();
    const savedOverride = localStorage.getItem(WHATSAPP_ORGANIZATION_KEY);
    const isCurrent = () => !controller.signal.aborted && token === getToken() &&
      baseAccountId === getAccountId() && savedOverride === localStorage.getItem(WHATSAPP_ORGANIZATION_KEY);

    setIsVerifying(true);
    try {
      const verified = await verifyPeakAccount(selectedId, token, controller.signal);
      if (!isCurrent()) return false;

      if (switchAccount) {
        if (selectedId === baseAccountId) {
          localStorage.removeItem(WHATSAPP_ORGANIZATION_KEY);
        } else {
          localStorage.setItem(WHATSAPP_ORGANIZATION_KEY, selectedId);
        }
        selectionRef.current = { id: selectedId, token };
        setOrganizationId(selectedId);
      }
      setAccount(verified);
      return true;
    } catch (error) {
      if (!isCurrent()) return false;
      const status = error instanceof PeakAccountVerificationError ? error.status : 0;
      if (status === 401) signalPmlUnauthorized();
      else {
        toast({
          title: status === 403 ? "Access denied" : "Verification failed",
          description: error instanceof PeakAccountVerificationError ? error.message : "Failed to connect. Please try again.",
          variant: "destructive",
        });
      }
      return false;
    } finally {
      if (verificationRef.current === controller) {
        verificationRef.current = undefined;
        setIsVerifying(false);
      }
    }
  }, [signalPmlUnauthorized]);

  useEffect(() => {
    removeLegacyWhatsAppCaches(localStorage);

    const loadSelection = () => {
      const token = getToken();
      const admin = hasRole(token, "SuperAdmin");
      const override = admin ? localStorage.getItem(WHATSAPP_ORGANIZATION_KEY)?.trim() : "";
      const id = token ? override || getAccountId() : "";
      if (id === selectionRef.current?.id && token === selectionRef.current?.token) return;

      if (token !== selectionRef.current?.token) {
        setSessionVersion((version) => version + 1);
        setPmlTokenExpired(!token && !!(selectionRef.current?.token || getAccountId()));
      }
      verificationRef.current?.abort();
      verificationRef.current = undefined;
      selectionRef.current = { id, token };
      setIsSuperAdmin(admin);
      setOrganizationId(id);
      setAccount(null);
      setIsLoading(false);
      setIsVerifying(false);
      if (id) void connectAccount(id);
    };

    loadSelection();
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== localStorage) return;
      if (event.key === null || ["token", "selectedAccountId", "orgId", WHATSAPP_ORGANIZATION_KEY].includes(event.key)) {
        loadSelection();
      }
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", loadSelection);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", loadSelection);
      verificationRef.current?.abort();
      selectionRef.current = undefined;
    };
  }, [connectAccount]);

  useEffect(() => {
    const onActivity = () => { lastActivityRef.current = Date.now(); };
    const events = ["mousedown", "mousemove", "keydown", "scroll", "touchstart", "click"];
    events.forEach((event) => window.addEventListener(event, onActivity, { passive: true }));
    const interval = setInterval(() => {
      const expiry = localStorage.getItem("tokenExpiration");
      if (expiry && Date.now() > Number(expiry) && Date.now() - lastActivityRef.current >= INACTIVITY_MS) {
        signalPmlUnauthorized();
      }
    }, 60 * 1000);
    return () => {
      events.forEach((event) => window.removeEventListener(event, onActivity));
      clearInterval(interval);
    };
  }, [signalPmlUnauthorized]);

  return (
    <ConfigContext.Provider value={{
      config: account?.config ?? EMPTY_CONFIG,
      isConfigured: account !== null,
      isLoading,
      isVerifying,
      isSuperAdmin,
      organizationId,
      organizationExternalId: organizationId,
      displayPhoneNumber: account?.displayPhoneNumber ?? "",
      connectAccount,
      pmlTokenExpired,
      signalPmlUnauthorized,
      signOut: signOutUser,
    }}>
      <Fragment key={`${sessionVersion}:${organizationId}`}>{children}</Fragment>
    </ConfigContext.Provider>
  );
}

export function useConfig() {
  const context = useContext(ConfigContext);
  if (!context) throw new Error("useConfig must be used within a ConfigProvider");
  return context;
}

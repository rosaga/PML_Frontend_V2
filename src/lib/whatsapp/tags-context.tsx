"use client";

import { createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode } from "react";
import { useConfig } from "./config-context";
import { fetchMessageList } from "./message-list-api";

export interface Tag {
  id: string;    // = label name (backend labels have no numeric IDs)
  name: string;
  color: string;
  createdAt: string;
}

export interface TagContact {
  tagId: string;
  mobileNo: string;
  addedAt: string;
}

interface TagsContextType {
  tags: Tag[];
  tagContacts: TagContact[];
  tagsLoading: boolean;
  tagsError: string;
  addTag: (name: string, color: string) => Tag;
  removeTag: (tagId: string) => void;
  addContactToTag: (mobileNo: string, tagId: string) => void;
  removeContactFromTag: (mobileNo: string, tagId: string) => void;
  getTagsForContact: (mobileNo: string) => Tag[];
  getContactsForTag: (tagId: string) => string[];
}

const TagsContext = createContext<TagsContextType | undefined>(undefined);

export const TAG_COLOR_OPTIONS = [
  { label: "Blue",   value: "#3B82F6" },
  { label: "Green",  value: "#10B981" },
  { label: "Amber",  value: "#F59E0B" },
  { label: "Red",    value: "#EF4444" },
  { label: "Purple", value: "#8B5CF6" },
  { label: "Cyan",   value: "#06B6D4" },
  { label: "Orange", value: "#F97316" },
  { label: "Pink",   value: "#EC4899" },
];

const DEFAULT_COLORS = ["#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#06B6D4", "#F97316", "#EC4899"];

function colorForIndex(i: number) {
  return DEFAULT_COLORS[i % DEFAULT_COLORS.length];
}

export function TagsProvider({ children }: { children: ReactNode }) {
  const { organizationId, isLoading: configLoading, signalPmlUnauthorized } = useConfig();

  const [tags, setTags] = useState<Tag[]>([]);
  const [tagContacts, setTagContacts] = useState<TagContact[]>([]);
  const [tagsLoading, setTagsLoading] = useState(true);
  const [tagsError, setTagsError] = useState("");

  // mobileNo → contact_id (needed for backend PATCH calls)
  const contactIdMapRef = useRef<Map<string, number>>(new Map());
  const primaryTags = useRef(new Map<string, string>());

  // The backend stores one label per contact. Keep custom colors and extra labels locally.

  const getColors = useCallback((): Record<string, string> => {
    if (!organizationId) return {};
    try { return JSON.parse(localStorage.getItem(`tag-colors-${organizationId}`) ?? "{}"); }
    catch { return {}; }
  }, [organizationId]);

  const saveColors = useCallback((c: Record<string, string>) => {
    if (organizationId) localStorage.setItem(`tag-colors-${organizationId}`, JSON.stringify(c));
  }, [organizationId]);

  const getAssignments = useCallback((): TagContact[] => {
    if (!organizationId) return [];
    try { return JSON.parse(localStorage.getItem(`whatsapp-local-tag-assignments-${organizationId}`) ?? "[]"); }
    catch { return []; }
  }, [organizationId]);

  const saveAssignments = useCallback((tcs: TagContact[]) => {
    if (organizationId) localStorage.setItem(`whatsapp-local-tag-assignments-${organizationId}`, JSON.stringify(tcs));
  }, [organizationId]);

  const requestTags = useCallback(async (options: RequestInit = {}) => {
    const token = localStorage.getItem("token");
    if (!token) {
      signalPmlUnauthorized();
      throw new Error("Please sign in again to manage WhatsApp tags.");
    }
    const headers = new Headers(options.headers);
    headers.set("x-auth-token", token);
    const response = await fetch(`/api/whatsapp/tags?organizationId=${encodeURIComponent(organizationId)}`, {
      ...options, headers, cache: "no-store",
    });
    if (response.status === 401) signalPmlUnauthorized();
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(typeof data?.error === "string" ? data.error : `Unable to load or update WhatsApp tags (HTTP ${response.status}).`);
    }
    return data;
  }, [organizationId, signalPmlUnauthorized]);

  const loadFromBackend = useCallback(async (signal: AbortSignal) => {
    if (!organizationId) return;
    setTagsLoading(true);
    setTagsError("");
    try {
      // 1. All label names for this org
      const labelsData = await requestTags({ signal });
      const labelNames: string[] = Array.isArray(labelsData?.data) ? labelsData.data : [];

      // 2. Recent messages → contactId map + single backend label per contact
      const msgsRes = await fetchMessageList(
        `/api/whatsapp/whatsapp-internal/messages/list?page=1&size=500&orderby=created_at%20DESC`,
        { headers: { "x-organization-id": organizationId }, signal },
      );
      const msgsData = await msgsRes.json();
      const messages: any[] = Array.isArray(msgsData?.data) ? msgsData.data : [];

      const newContactIdMap = new Map<string, number>();
      const backendLabelMap = new Map<string, string>(); // mobileNo → single label from backend
      const seen = new Set<string>();

      for (const msg of messages) {
        const no: string = msg.mobile_no;
        if (!no) continue;
        if (msg.contact_id) newContactIdMap.set(no, msg.contact_id);
        if (!seen.has(no)) {
          seen.add(no);
          if (msg.label) backendLabelMap.set(no, msg.label);
        }
      }

      if (signal.aborted) return;
      contactIdMapRef.current = newContactIdMap;
      primaryTags.current = backendLabelMap;

      // 3. Build Tag objects — names from backend + locally created, colors from localStorage
      const colors = getColors();
      const allNames = Array.from(new Set([...labelNames, ...Object.keys(colors)]));
      setTags(allNames.map((name, i) => ({
        id: name, name, color: colors[name] ?? colorForIndex(i), createdAt: new Date().toISOString(),
      })));

      const stored = getAssignments();
      const merged = [...stored];
      const storedKeys = new Set(stored.map((assignment) => `${assignment.mobileNo}:${assignment.tagId}`));
      for (const [mobileNo, tagId] of Array.from(backendLabelMap)) {
        if (!storedKeys.has(`${mobileNo}:${tagId}`)) {
          merged.push({ tagId, mobileNo, addedAt: new Date().toISOString() });
        }
      }
      setTagContacts(merged);
    } catch (error) {
      if (signal.aborted) return;
      setTagsError(error instanceof Error ? error.message : "Unable to load WhatsApp tags.");
    } finally {
      if (!signal.aborted) setTagsLoading(false);
    }
  }, [organizationId, getColors, getAssignments, requestTags]);

  useEffect(() => {
    if (configLoading) return;
    if (!organizationId) {
      setTagsLoading(false);
      return;
    }
    const controller = new AbortController();
    void loadFromBackend(controller.signal);
    return () => controller.abort();
  }, [configLoading, organizationId, loadFromBackend]);

  // ── Tag CRUD ────────────────────────────────────────────────────────────────

  const addTag = useCallback(
    (name: string, color: string): Tag => {
      const trimmed = name.trim();
      const tag: Tag = { id: trimmed, name: trimmed, color, createdAt: new Date().toISOString() };
      const colors = getColors();
      colors[trimmed] = color;
      saveColors(colors);
      setTags((prev) => (prev.some((t) => t.id === trimmed) ? prev : [...prev, tag]));
      // Backend label is created implicitly when first assigned to a contact
      return tag;
    },
    [getColors, saveColors],
  );

  const removeTag = useCallback(
    (tagId: string) => {
      setTags((prev) => prev.filter((t) => t.id !== tagId));
      saveAssignments(getAssignments().filter((tc) => tc.tagId !== tagId));
      setTagContacts((current) => current.filter((tc) => tc.tagId !== tagId));
      const colors = getColors();
      delete colors[tagId];
      saveColors(colors);
    },
    [getColors, saveColors, getAssignments, saveAssignments],
  );

  // ── Contact↔Tag mutations ───────────────────────────────────────────────────

  const addContactToTag = useCallback(
    (mobileNo: string, tagId: string) => {
      const contactId = contactIdMapRef.current.get(mobileNo);
      if (!contactId) return;

      setTagsError("");
      requestTags({
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contact_id: contactId, label: tagId }),
      }).then(() => {
        const assignment = { tagId, mobileNo, addedAt: new Date().toISOString() };
        const sameAssignment = (tc: TagContact) => tc.tagId === tagId && tc.mobileNo === mobileNo;
        const previousTag = primaryTags.current.get(mobileNo);
        const extras = getAssignments().filter((tc) => !sameAssignment(tc));
        if (previousTag && previousTag !== tagId && !extras.some((tc) => tc.mobileNo === mobileNo && tc.tagId === previousTag)) {
          extras.push({ ...assignment, tagId: previousTag });
        }
        saveAssignments(extras);
        primaryTags.current.set(mobileNo, tagId);
        setTagContacts((current) => current.some(sameAssignment) ? current : [...current, assignment]);
      }).catch((error) => setTagsError(error instanceof Error ? error.message : "Unable to update WhatsApp tags."));
    },
    [getAssignments, saveAssignments, requestTags],
  );

  const removeContactFromTag = useCallback(
    (mobileNo: string, tagId: string) => {
      const contactId = contactIdMapRef.current.get(mobileNo);
      if (!contactId) return;

      const keepAssignment = (tc: TagContact) => tc.tagId !== tagId || tc.mobileNo !== mobileNo;
      if (primaryTags.current.get(mobileNo) !== tagId) {
        saveAssignments(getAssignments().filter(keepAssignment));
        setTagContacts((current) => current.filter(keepAssignment));
        return;
      }
      const remainingTag = tagContacts.find((tc) => tc.mobileNo === mobileNo && keepAssignment(tc))?.tagId ?? "";
      setTagsError("");
      requestTags({
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contact_id: contactId, label: remainingTag }),
      }).then(() => {
        saveAssignments(getAssignments().filter((tc) =>
          keepAssignment(tc) && (tc.mobileNo !== mobileNo || tc.tagId !== remainingTag)
        ));
        if (remainingTag) primaryTags.current.set(mobileNo, remainingTag);
        else primaryTags.current.delete(mobileNo);
        setTagContacts((current) => current.filter(keepAssignment));
      }).catch((error) => setTagsError(error instanceof Error ? error.message : "Unable to update WhatsApp tags."));
    },
    [getAssignments, saveAssignments, requestTags, tagContacts],
  );

  // ── Derived getters ─────────────────────────────────────────────────────────

  const getTagsForContact = useCallback(
    (mobileNo: string): Tag[] => {
      const ids = tagContacts.filter((tc) => tc.mobileNo === mobileNo).map((tc) => tc.tagId);
      return tags.filter((t) => ids.includes(t.id));
    },
    [tags, tagContacts],
  );

  const getContactsForTag = useCallback(
    (tagId: string): string[] =>
      tagContacts.filter((tc) => tc.tagId === tagId).map((tc) => tc.mobileNo),
    [tagContacts],
  );

  return (
    <TagsContext.Provider
      value={{
        tags,
        tagContacts,
        tagsLoading,
        tagsError,
        addTag,
        removeTag,
        addContactToTag,
        removeContactFromTag,
        getTagsForContact,
        getContactsForTag,
      }}
    >
      {children}
    </TagsContext.Provider>
  );
}

export function useTags() {
  const ctx = useContext(TagsContext);
  if (!ctx) throw new Error("useTags must be used within TagsProvider");
  return ctx;
}

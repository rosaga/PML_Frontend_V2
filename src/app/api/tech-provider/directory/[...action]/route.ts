import { NextRequest, NextResponse } from "next/server";
import { directoryPageSize, maxContactImportSize, normalizeDirectoryPhone } from "@/lib/tech-provider/directory";

const base = (process.env.PEAKDATA_API_BASE_URL || "https://peakdata-jja4kcvvdq-ez.a.run.app/api/v2").replace(/\/+$/, "");
const headers = { "Cache-Control": "private, no-store" };
const idPattern = /^[1-9][0-9]{0,15}$/;
const organizationPattern = /^[a-z0-9][a-z0-9._:-]{0,63}$/i;
const fields = { mobile: "mobile_no", first: "first_name", last: "last_name" } as const;

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers });
}

function textValue(value: unknown, limit: number) {
  if (typeof value !== "string" || value.includes("\0") || new TextEncoder().encode(value.trim()).length > limit) return null;
  return value.trim();
}

function numberId(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function literalMatch(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

async function directory(request: NextRequest, { params }: { params: { action: string[] } }) {
  const authorization = request.headers.get("authorization") || "";
  const org = request.nextUrl.searchParams.get("organization_id") || "";
  if (!/^Bearer [^\s]+$/i.test(authorization)) return reply({ error: "Sign in again to manage this directory." }, 401);
  if (!organizationPattern.test(org)) return reply({ error: "Select an organization." }, 400);

  const method = request.method;
  const [resource, id, operation, member, ...extra] = params.action;
  const validId = (value: string | undefined) => Boolean(value && idPattern.test(value) && Number.isSafeInteger(Number(value)));
  if (extra.length) return reply({ error: "Directory action unavailable." }, 404);

  const upstream = async (path: string, verb = method, body?: FormData | object, query?: URLSearchParams, v1 = false) => {
    const api = v1 ? base.replace(/\/v2$/, "/v1") : base;
    return fetch(`${api}/organization/${encodeURIComponent(org)}${path}${query ? `?${query}` : ""}`, {
      method: verb, cache: "no-store", redirect: "error",
      headers: { Authorization: authorization, ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}) },
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(body instanceof FormData ? 45000 : 15000)]),
    });
  };

  const respond = async (response: Response) => {
    if (response.ok) {
      const data = await response.text();
      if (!data) return new NextResponse(null, { status: response.status, headers });
      return new NextResponse(data, { status: response.status, headers: { ...headers, "Content-Type": "application/json" } });
    }
    const payload = await response.json().catch(() => ({}));
    const known = payload?.msg === "Contact already exists" ? payload.msg : "";
    const messages: Record<number, string> = {
      400: "Peakdata rejected this request. Check the submitted values.",
      401: "Sign in again to access the shared directory.",
      403: "You do not have permission for this directory action.",
      404: "The contact or group was not found in this organization.",
      409: "The directory changed. Refresh and try again.",
    };
    return reply({ error: known || messages[response.status] || "Peakdata could not complete this request." }, response.status);
  };

  const paramsIn = request.nextUrl.searchParams;
  const page = Number(paramsIn.get("page") || "1");
  const size = Number(paramsIn.get("size") || String(directoryPageSize));
  const search = textValue(paramsIn.get("search") || "", 120);
  const tag = textValue(paramsIn.get("tag") || "", 55);
  const status = paramsIn.get("status") || "";
  if (!Number.isInteger(page) || page < 1 || page > 10000 || !Number.isInteger(size) || size < 1 || size > 100 ||
    search === null || tag === null || !["", "ACTIVE", "DEACTIVE"].includes(status)) {
    return reply({ error: "Check the directory filters." }, 400);
  }
  const query = new URLSearchParams({ page: String(page), size: String(size), orderby: "id ASC" });
  const json = () => request.json().catch(() => null);
  const invalid = () => reply({ error: "Check the directory form and try again." }, 400);

  try {
    if (resource === "tags" && !id && method === "GET") {
      return await respond(await upstream("/contact/label", "GET", undefined, undefined, true));
    }
    if (resource === "contacts" && id === "import" && !operation && method === "POST") {
      const length = Number(request.headers.get("content-length"));
      if (length > maxContactImportSize + 65536) return reply({ error: "Choose a CSV up to 5 MiB." }, 413);
      const data = await request.formData().catch(() => null);
      const file = data?.get("contacts");
      if (!file || typeof file === "string" || !/\.csv$/i.test(file.name) || !file.size || file.size > maxContactImportSize) {
        return reply({ error: "Choose a nonempty CSV up to 5 MiB." }, 400);
      }
      const form = new FormData();
      form.append("contacts", file, "contacts.csv");
      form.append("service", "WHATSAPP");
      const group = paramsIn.get("group_id");
      if (group) {
        if (!validId(group)) return invalid();
        const groupResponse = await upstream("/group", "GET", undefined, new URLSearchParams({ "eq__groups.id": group, eq__is_deleted: "false", eq__status: "ACTIVE", page: "1", size: "1" }));
        if (!groupResponse.ok) return await respond(groupResponse);
        const info = await groupResponse.json();
        if (!Array.isArray(info?.data) || !info.data.some((row: { id: number }) => String(row.id) === group)) {
          return reply({ error: "The group was not found in this organization." }, 404);
        }
        form.append("group_id", group);
      }
      return await respond(await upstream("/contact/upload", "POST", form));
    }
    if (resource === "contacts" && !id && method === "POST") {
      const data = await json();
      const phone = typeof data?.mobile_no === "string" ? normalizeDirectoryPhone(data.mobile_no) : "";
      const first = textValue(data?.first_name, 100);
      const last = textValue(data?.last_name, 100);
      const email = textValue(data?.email ?? "", 254);
      const label = textValue(data?.label, 55);
      if (!phone || first === null || last === null || email === null || label === null) return invalid();
      return await respond(await upstream("/contact", "POST", {
        mobile_no: phone, first_name: first, last_name: last, label, ...(email && { metadata: { EMAIL: email } }),
      }));
    }
    if (resource === "contacts" && (!id || validId(id)) && !operation && method === "GET") {
      query.set("eq__is_deleted", "false");
      if (id) { query.set("eq__id", id); query.set("size", "1"); }
      else {
        if (status) query.set("eq__status", status);
        if (tag) query.set("eq__label", tag);
        const field = paramsIn.get("field") || "mobile";
        if (!Object.hasOwn(fields, field)) return invalid();
        if (search) query.set(`ilike__${fields[field as keyof typeof fields]}`, literalMatch(search));
      }
      return await respond(await upstream("/contact", "GET", undefined, query));
    }
    if (resource === "contacts" && validId(id) && !member) {
      if (method === "PATCH" && operation === "details") {
        const data = await json();
        const updates: Record<string, string> = {};
        for (const [key, limit] of [["first_name", 100], ["last_name", 100], ["label", 55]] as const) {
          if (!data || !Object.hasOwn(data, key)) continue;
          const value = textValue(data[key], limit);
          if (value === null) return invalid();
          updates[key] = value;
        }
        if (!Object.keys(updates).length) return invalid();
        return await respond(await upstream("/contact/label", "PATCH", { contact_id: Number(id), ...updates }, undefined, true));
      }
      if (method === "PATCH" && (operation === "deactivate" || operation === "reactivate")) {
        return await respond(await upstream(`/contact/${id}${operation === "reactivate" ? "/reactivate" : ""}`));
      }
      if (method === "DELETE" && !operation) return await respond(await upstream(`/contact/${id}`));
    }
    if (resource === "groups" && (!id || validId(id)) && !operation) {
      if (method === "GET") {
        query.set("eq__is_deleted", "false");
        query.set("orderby", "groups.id ASC");
        if (id) { query.set("eq__groups.id", id); query.set("size", "1"); }
        else if (search) query.set("ilike__name", literalMatch(search));
        return await respond(await upstream("/group", "GET", undefined, query));
      }
      if (method === "POST" && !id) {
        const data = await json();
        const name = textValue(data?.name, 64);
        const description = textValue(data?.description, 1000);
        if (!name || description === null) return invalid();
        return await respond(await upstream("/group", "POST", { name, description: description || name }));
      }
      if (method === "DELETE" && id) return await respond(await upstream(`/group/${id}`));
    }
    if (resource === "groups" && validId(id) && operation === "members") {
      const path = `/groups/${id}/contacts`;
      if (method === "GET" && !member) {
        query.set("orderby", "contact_groups.id ASC");
        if (search) query.set('ilike__"Contact".mobile_no', literalMatch(search));
        return await respond(await upstream(path, "GET", undefined, query));
      }
      if (method === "POST" && !member) {
        const data = await json();
        const ids: unknown = data?.contact_ids;
        if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100 || !ids.every(numberId)) return invalid();
        return await respond(await upstream(path, "POST", Array.from(new Set(ids), (contact_id) => ({ contact_id, status_id: "ACTIVE" }))));
      }
      if (method === "DELETE" && validId(member)) return await respond(await upstream(`${path}/${member}`));
    }
    return reply({ error: "Directory action unavailable." }, 404);
  } catch {
    return reply({ error: "The shared directory did not respond. Refresh before retrying a change." }, 502);
  }
}

export const GET = directory;
export const POST = directory;
export const PATCH = directory;
export const DELETE = directory;

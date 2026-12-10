import { NextRequest, NextResponse } from "next/server";

const PEAKDATA_V1 = "https://peakdata-jja4kcvvdq-ez.a.run.app/api/v1";
const PEAKDATA_V2 = "https://peakdata-jja4kcvvdq-ez.a.run.app/api/v2";

function tryParse(text: string) {
  try { return JSON.parse(text); } catch { return text; }
}

function authHeaders(token: string) {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

// GET /api/contacts?organizationId=...              → list all (V2)
// GET /api/contacts?organizationId=...&mobileNo=... → lookup by mobile_no (V2 filter)
// Requires: x-auth-token header (Keycloak JWT from localStorage "token")
export async function GET(request: NextRequest) {
  const orgId    = request.nextUrl.searchParams.get("organizationId");
  const mobileNo = request.nextUrl.searchParams.get("mobileNo");
  const token    = request.headers.get("x-auth-token") ?? "";

  if (!orgId)  return NextResponse.json({ error: "organizationId required" }, { status: 400 });
  if (!token)  return NextResponse.json({ error: "x-auth-token header required" }, { status: 401 });

  const headers = authHeaders(token);

  // Lookup by mobile_no — ilike for flexible number format matching
  if (mobileNo) {
    const url = `${PEAKDATA_V2}/organization/${encodeURIComponent(orgId)}/contact?ilike__mobile_no=${encodeURIComponent(mobileNo)}&orderby=created_at%20DESC&page=1&size=10`;
    try {
      const res = await fetch(url, { headers, cache: "no-store" });
      const data = tryParse(await res.text());
      if (!res.ok) return NextResponse.json(data, { status: res.status });
      let contact = null;
      if (Array.isArray(data?.data) && data.data.length > 0) {
        // Prefer ACTIVE contact with names set, then any ACTIVE, then first result
        contact =
          data.data.find((c: any) => c.status === "ACTIVE" && (c.first_name || c.last_name)) ??
          data.data.find((c: any) => c.status === "ACTIVE") ??
          data.data[0];
      }
      return NextResponse.json(contact, { status: contact ? res.status : 404 });
    } catch (err: any) {
      return NextResponse.json({ error: err.message }, { status: 500 });
    }
  }

  // List all
  const size = request.nextUrl.searchParams.get("size") ?? "20";
  const url  = `${PEAKDATA_V2}/organization/${encodeURIComponent(orgId)}/contact?orderby=created_at%20DESC&page=1&size=${encodeURIComponent(size)}`;
  try {
    const res = await fetch(url, { headers, cache: "no-store" });
    if (res.status === 401) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (res.status === 204) return new NextResponse(null, { status: 204 });
    return NextResponse.json(tryParse(await res.text()), { status: res.status });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST /api/contacts?organizationId=...
// body: { mobile_no, metadata: { FIRSTNAME?, LASTNAME? } }
// Requires: x-auth-token header (Keycloak JWT from localStorage "token")
export async function POST(request: NextRequest) {
  const orgId = request.nextUrl.searchParams.get("organizationId");
  const token = request.headers.get("x-auth-token") ?? "";
  if (!orgId)  return NextResponse.json({ error: "organizationId required" }, { status: 400 });
  if (!token)  return NextResponse.json({ error: "x-auth-token header required" }, { status: 401 });

  try {
    const body = await request.json();
    const res = await fetch(`${PEAKDATA_V2}/organization/${encodeURIComponent(orgId)}/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    if (res.status === 204) return new NextResponse(null, { status: 204 });
    return NextResponse.json(tryParse(await res.text()), { status: res.status });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// PATCH /api/contacts?organizationId=...
// body: { contact_id, first_name?, last_name?, label? }
export async function PATCH(request: NextRequest) {
  const orgId = request.nextUrl.searchParams.get("organizationId");
  const token = request.headers.get("x-auth-token") ?? "";
  if (!token) return NextResponse.json({ error: "x-auth-token header required" }, { status: 401 });
  if (!orgId) return NextResponse.json({ error: "organizationId required" }, { status: 400 });

  try {
    const body = await request.json();
    if (!body.contact_id) {
      return NextResponse.json({ error: "contact_id is required" }, { status: 400 });
    }

    const res = await fetch(`${PEAKDATA_V1}/organization/${encodeURIComponent(orgId)}/contact/label`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(body),
    });
    if (res.status === 204) return new NextResponse(null, { status: 204 });
    return NextResponse.json(tryParse(await res.text()), { status: res.status });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to update contact" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";

const PEAKDATA_V2 = (process.env.PEAKDATA_API_BASE_URL || "https://peakdata-jja4kcvvdq-ez.a.run.app/api/v2").replace(/\/+$/, "");
const organizationIdFormat = /^[a-z0-9][a-z0-9._:-]{0,63}$/i;
const phoneFormat = /^[1-9][0-9]{6,14}$/;

type Contact = { mobile_no: string; first_name?: string; last_name?: string };

function phoneNumber(mobile: string) {
  const number = mobile.trim().replace(/^(\+|00)/, "").replace(/\D/g, "");
  return /^0[17][0-9]{8}$/.test(number) ? `254${number.slice(1)}` : number;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const organization = params.get("organization_id") || "";
  const search = (params.get("search") || "").trim();
  const numbers = Array.from(new Set((params.get("numbers") || "").split(",").filter(Boolean)));
  const token = request.headers.get("authorization");
  if (!token?.startsWith("Bearer ")) return NextResponse.json({ error: "Sign in to view contacts." }, { status: 401 });
  if (!organizationIdFormat.test(organization) || search.length > 160 || numbers.length > 30 ||
    !numbers.every((number) => phoneFormat.test(number)) || Boolean(search) === Boolean(numbers.length)) {
    return NextResponse.json({ error: "Invalid contact lookup." }, { status: 400 });
  }

  const load = async (filters: Record<string, string>) => {
    const query = new URLSearchParams({ ...filters, eq__status: "ACTIVE", orderby: "created_at DESC", page: "1", size: "100" });
    const response = await fetch(`${PEAKDATA_V2}/organization/${encodeURIComponent(organization)}/contact?${query}`, {
      headers: { Authorization: token }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Could not read authorized contacts.");
    const result = await response.json() as { data: Contact[] };
    return result.data;
  };

  try {
    let data: Contact[];
    if (search) {
      const term = search.replace(/[%_\\]/g, "").trim();
      if (!term || /^[\d +().-]+$/.test(term)) return NextResponse.json({});
      const parts = term.split(/\s+/);
      const filters: Record<string, string>[] = parts.length > 1
        ? [{ ilike__first_name: parts.slice(0, -1).join(" "), ilike__last_name: parts[parts.length - 1] }]
        : [{ ilike__first_name: term }, { ilike__last_name: term }];
      data = (await Promise.all(filters.map((filter) => load(filter)))).flat();
    } else {
      const variants = numbers.flatMap((number) => /^254[17][0-9]{8}$/.test(number)
        ? [number, `+${number}`, `0${number.slice(3)}`] : [number, `+${number}`]);
      data = await load({ in__mobile_no: variants.join(",") });
    }
    const names: Record<string, string> = {};
    for (const contact of data) {
      const number = phoneNumber(contact.mobile_no);
      const name = [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim();
      if (phoneFormat.test(number) && (search || numbers.includes(number)) && name && !names[number]) names[number] = name;
      if (Object.keys(names).length === 60) break;
    }
    return NextResponse.json(names, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Contact names are unavailable." }, { status: 502 });
  }
}

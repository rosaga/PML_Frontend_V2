export const AIRTIME_CSV_TEMPLATE = "msisdn,amount\n254700000001,50\n254700000002,100\n254700000003,25.50\n";
export const AIRTIME_SINGLE_CSV_TEMPLATE = "mobile,firstName,lastName\n0711223344,John,Doe\n0722334455,Jane,Smith\n";

// Keep currency arithmetic in integer cents, including shared-amount batches.
export function kesToCents(value) {
  const text = String(value ?? "").trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) throw new Error("Use a positive KES amount with at most two decimal places.");
  const [whole, fraction = ""] = text.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new Error("Use a positive KES amount within the supported range.");
  return cents;
}

export const formatKes = (cents) => (cents / 100).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// RFC 4180 quoting, escaped quotes and embedded newlines; reject malformed input
// instead of previewing a different set of recipients from the uploaded file.
export function parseAirtimeCsv(text) {
  const source = String(text ?? "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const records = [];
  let row = [], field = "", quoted = false, closed = false, started = false;
  const pushField = () => { row.push(field); field = ""; closed = false; };
  const pushRow = () => {
    pushField();
    if (started || row.length > 1 || row[0] !== "") records.push(row);
    row = []; started = false;
  };
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else field += char;
      continue;
    }
    if (char === ",") { started = true; pushField(); }
    else if (char === "\n") pushRow();
    else if (char === '"' && !field && !closed) { quoted = true; started = true; }
    else {
      if (closed || char === '"') throw new Error("Invalid CSV quoting. Use commas and double-quoted fields.");
      started = true; field += char;
    }
  }
  if (quoted) throw new Error("Invalid CSV: a quoted field is not closed.");
  if (started || row.length || field) pushRow();
  if (records.length < 2) throw new Error("CSV must contain a header and at least one recipient.");
  const headers = records[0].map((header) => header.trim());
  if (!headers[0] || /^[+\d]/.test(headers[0])) throw new Error("Include a header row with the phone number column first (for example, msisdn).");
  const amountColumns = headers.flatMap((header, index) => header.toLowerCase() === "amount" ? [index] : []);
  if (amountColumns.length > 1 || amountColumns[0] === 0) throw new Error("CSV must have the phone number first and only one amount column after it.");
  const amountColumn = amountColumns[0] ?? -1;
  const rows = records.slice(1).map((values, index) => {
    const rowNumber = index + 2;
    if (values.length !== headers.length) throw new Error(`CSV row ${rowNumber} has ${values.length} columns; expected ${headers.length}.`);
    const msisdn = values[0].trim();
    if (!/^\+?\d+$/.test(msisdn)) throw new Error(`CSV row ${rowNumber} needs a phone number in the first column, using digits and an optional leading +.`);
    let cents = null;
    if (amountColumn >= 0) {
      try { cents = kesToCents(values[amountColumn]); }
      catch (error) { throw new Error(`CSV row ${rowNumber}: ${error.message}`); }
    }
    return { rowNumber, msisdn, cents };
  });
  return { rows, hasAmountColumn: amountColumn >= 0 };
}

export function previewAirtimeCsv(parsed, sharedAmount, rewardType) {
  if (rewardType !== undefined && rewardType !== "single" && rewardType !== "dynamic") throw new Error("Select Single reward or Dynamic.");
  if (rewardType === "single" && parsed.hasAmountColumn) throw new Error("Single reward uses the selected airtime amount. Upload a CSV without an amount column, or select Dynamic to use the CSV amounts.");
  if (rewardType === "dynamic" && !parsed.hasAmountColumn) throw new Error("Dynamic rewards need an amount column for every recipient. Download the Dynamic CSV template.");
  const sharedCents = parsed.hasAmountColumn ? null : kesToCents(sharedAmount);
  const counts = new Map();
  let totalCents = 0;
  const rows = parsed.rows.map((row) => {
    const cents = parsed.hasAmountColumn ? row.cents : sharedCents;
    totalCents += cents;
    if (!Number.isSafeInteger(totalCents)) throw new Error("The CSV total exceeds the supported range.");
    counts.set(row.msisdn, (counts.get(row.msisdn) || 0) + 1);
    return { ...row, cents };
  });
  const duplicates = Array.from(counts, ([msisdn, count]) => ({ msisdn, count })).filter((item) => item.count > 1);
  return { rows, totalCents, recipientCount: rows.length, duplicates, duplicateCount: duplicates.reduce((sum, item) => sum + item.count - 1, 0) };
}

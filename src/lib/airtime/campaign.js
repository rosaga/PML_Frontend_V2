import { kesToCents } from "./csv";

const pad = (value) => String(value).padStart(2, "0");
const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

function timestampParts(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.exec(value || "");
  if (!match) throw new Error("Enter a start date and time with an explicit timezone offset.");
  const [, year, month, day, hour, minute, second, , offset] = match;
  if (+year < 1000 || +month < 1 || +month > 12 || +day < 1 || +day > daysInMonth(+year, +month) || +hour > 23 || +minute > 59 || +second > 59 || (offset !== "Z" && (+offset.slice(1, 3) > 23 || +offset.slice(4) > 59)) || !Number.isFinite(Date.parse(value))) {
    throw new Error("Enter a valid start date and time.");
  }
  return { year: +year, month: +month, day: +day, clockAndOffset: value.slice(10) };
}

export function nairobiTimestamp(value) {
  const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? `${value}:00+03:00` : "";
  timestampParts(timestamp);
  return timestamp;
}

export function firstMonthlyOccurrence(scheduled, selectedDay) {
  const parts = timestampParts(scheduled);
  if (!Number.isInteger(selectedDay) || selectedDay < 1 || selectedDay > 31) throw new Error("Select a monthly day from 1 to 31.");
  let { year, month } = parts;
  let day = Math.min(selectedDay, daysInMonth(year, month));
  if (day < parts.day) {
    if (++month === 13) { month = 1; year++; }
    day = Math.min(selectedDay, daysInMonth(year, month));
  }
  return `${year}-${pad(month)}-${pad(day)}${parts.clockAndOffset}`;
}

export function optionalSmsFields(message, senderId, messageKey = "message") {
  if (!String(message ?? "").trim()) return {};
  const id = Number(senderId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Select a sender ID for the optional SMS.");
  return { [messageKey]: String(message).trim(), sender_id: id };
}

export function airtimeCampaignPayload(form, now = Date.now()) {
  const name = String(form.name ?? "").trim();
  if (!name) throw new Error("Campaign name is required.");
  const groupId = Number(form.group_id);
  if (!Number.isSafeInteger(groupId) || groupId <= 0) throw new Error("Select a contact group.");
  const payload = { name, group_id: groupId, airtime_amount: kesToCents(form.airtime_amount) / 100 };
  const interval = form.repeat_interval || "once";
  if (!["once", "daily", "weekly", "monthly"].includes(interval)) throw new Error("Select a valid recurrence.");
  if (form.scheduled) {
    timestampParts(form.scheduled);
    if (Date.parse(form.scheduled) <= now) throw new Error("Select a future start date and time.");
    payload.scheduled = form.scheduled;
  }
  if (interval !== "once") {
    if (!payload.scheduled) throw new Error("Recurring campaigns require a future start date and time.");
    payload.repeat_interval = interval;
    payload.repeat_forever = form.repeat_forever === true;
    if (!payload.repeat_forever) {
      const total = Number(form.total_occurrences);
      if (!Number.isSafeInteger(total) || total < 1) throw new Error("Total occurrences must be a whole number of at least 1.");
      payload.repeat_count = total - 1;
    }
    if (interval === "monthly") {
      const day = form.repeat_day_of_month === "" || form.repeat_day_of_month == null ? timestampParts(payload.scheduled).day : Number(form.repeat_day_of_month);
      firstMonthlyOccurrence(payload.scheduled, day);
      payload.repeat_day_of_month = day;
    }
  }
  return { ...payload, ...optionalSmsFields(form.content_message, form.sender_id, "content_message") };
}

export function campaignRecurrence(campaign) {
  const interval = String(campaign.repeat_interval || "").toLowerCase();
  if (!interval) return "Once";
  const day = campaign.repeat_day_of_month || Number(campaign.scheduled?.slice(8, 10));
  const frequency = interval === "monthly" ? `Monthly · day ${day}` : interval === "weekly" ? "Weekly" : interval === "daily" ? "Daily" : interval;
  return `${frequency} · ${campaign.repeat_forever ? "forever" : `${Number(campaign.repeat_count || 0) + 1} total occurrences`}`;
}

export function savedCampaignStart(value) {
  return !value || value.startsWith("0001-") ? "Immediate" : value.replace("T", " ");
}

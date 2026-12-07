export const SMS_REPORT_START_YEAR = 2024;

// Match /organization/{orgId}/sms-efficiency-report exactly, including the
// provider's two spellings of "Received Pending Confirmation".
const successfulSmsStatuses = new Set([
  "DeliveredToTerminal",
  "Success",
  "SUCCESS",
  "Accepted for processing",
  "Received Pending Confirmation",
  "Recieved Pending Confirmation",
]);

export function isSmsSuccessful(status: unknown): boolean {
  return typeof status === "string" && successfulSmsStatuses.has(status);
}

export const SMS_MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export type SmsReportRange = {
  group: "yearly" | "monthly" | "daily";
  startDate: string;
  endDate: string;
};

const pad = (value: number) => String(value).padStart(2, "0");

export function localDateKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// These inclusive calendar dates match the report endpoints. Do not convert
// local midnight to UTC: that can move the selected date to the previous day.
export function getSmsReportRange(year: string, month: string, now = new Date()): SmsReportRange {
  const today = localDateKey(now);
  const selectedYear = year ? Number(year) : null;
  const selectedMonth = month ? Number(month) : null;
  if (selectedYear !== null && (!/^\d{4}$/.test(year) || selectedYear < SMS_REPORT_START_YEAR || selectedYear > now.getFullYear())) {
    throw new Error("Select a year within the reporting period.");
  }
  if (selectedMonth !== null && (!/^\d{1,2}$/.test(month) || !Number.isInteger(selectedMonth) || selectedMonth < 1 || selectedMonth > 12 || selectedYear === null)) {
    throw new Error("Select a year before selecting a valid month.");
  }

  let group: SmsReportRange["group"] = "yearly";
  let startDate = `${SMS_REPORT_START_YEAR}-01-01`;
  let endDate = today;
  if (selectedYear !== null) {
    group = "monthly";
    startDate = `${year}-01-01`;
    endDate = `${year}-12-31`;
    if (selectedMonth !== null) {
      group = "daily";
      const lastDay = new Date(Date.UTC(selectedYear, selectedMonth, 0)).getUTCDate();
      startDate = `${year}-${pad(selectedMonth)}-01`;
      endDate = `${year}-${pad(selectedMonth)}-${pad(lastDay)}`;
    }
  }
  if (startDate > today) throw new Error("Select a period that has already started.");
  return { group, startDate, endDate: endDate > today ? today : endDate };
}

export function getSmsReportPeriods(range: SmsReportRange) {
  const periods: string[] = [];
  const date = new Date(`${range.startDate}T00:00:00Z`);
  const end = new Date(`${range.endDate}T00:00:00Z`);
  while (date <= end) {
    const key = date.toISOString().slice(0, 10);
    periods.push(key.slice(0, range.group === "yearly" ? 4 : range.group === "monthly" ? 7 : 10));
    if (range.group === "yearly") date.setUTCFullYear(date.getUTCFullYear() + 1);
    else if (range.group === "monthly") date.setUTCMonth(date.getUTCMonth() + 1);
    else date.setUTCDate(date.getUTCDate() + 1);
  }
  return periods;
}

export function smsPeriodLabel(period: string, group: SmsReportRange["group"]) {
  if (group === "yearly") return period;
  const [, month, day] = period.split("-");
  const name = SMS_MONTH_NAMES[Number(month) - 1];
  return group === "monthly" ? name : `${name} ${Number(day)}`;
}

export function reportNumber(value: unknown): number | null {
  if ((typeof value !== "number" && typeof value !== "string") || String(value).trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export type SmsGraphRow = { period: string; [key: string]: unknown };

export function getSmsGraphRows<T extends SmsGraphRow>(graph: T[], range: SmsReportRange) {
  const rows = new Map<string, T>();
  const periods = new Set(getSmsReportPeriods(range));
  // Match the entire period, including its year and month. Matching only a day
  // or month number can pull unrelated data into the selected period.
  for (const row of graph) {
    if (row && typeof row.period === "string" && periods.has(row.period)) rows.set(row.period, row);
  }
  return rows;
}

type BalanceReport = {
  balance_current?: unknown;
  recharged_all_time?: unknown;
  consumed_all_time?: unknown;
  consumed_in_range?: unknown;
};

export function buildSmsBalanceChart(graph: SmsGraphRow[], report: BalanceReport, range: SmsReportRange, now = new Date()) {
  const periods = getSmsReportPeriods(range);
  const rows = getSmsGraphRows(graph, range);
  const currentBalance = reportNumber(report.balance_current);
  const recharged = reportNumber(report.recharged_all_time);
  const consumed = reportNumber(report.consumed_all_time);
  const consumptionBreakdownMissing = rows.size === 0 && (reportNumber(report.consumed_in_range) ?? 0) > 0;
  const today = localDateKey(now);
  const currentPeriod = today.slice(0, range.group === "yearly" ? 4 : range.group === "monthly" ? 7 : 10);
  const includesToday = range.startDate <= today && range.endDate >= today;
  const reportedCurrent = includesToday ? reportNumber(rows.get(currentPeriod)?.balance) : null;
  const differs = (a: number, b: number) => Math.abs(a - b) > 0.000001;
  const balanceHistoryMismatch = currentBalance !== null && (
    (recharged !== null && consumed !== null && differs(recharged - consumed, currentBalance)) ||
    (reportedCurrent !== null && differs(reportedCurrent, currentBalance))
  );

  return {
    categories: periods.map((period) => smsPeriodLabel(period, range.group)),
    consumed: periods.map((period) => consumptionBreakdownMissing ? null : reportNumber(rows.get(period)?.consumed) ?? 0),
    balance: periods.map((period) => {
      // The live balance is valid only for the bucket containing today. Missing
      // or inconsistent historical balances stay unknown, never synthesized.
      if (includesToday && period === currentPeriod && currentBalance !== null) return currentBalance;
      if (balanceHistoryMismatch) return null;
      return reportNumber(rows.get(period)?.balance);
    }),
    balanceHistoryMismatch,
    consumptionBreakdownMissing,
  };
}

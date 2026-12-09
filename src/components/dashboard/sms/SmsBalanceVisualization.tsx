"use client";

import React, { useEffect, useMemo, useRef } from "react";
import Highcharts from "highcharts";
import { Alert, Box } from "@mui/material";
import { useSmsReport } from "./useSmsReport";
import { buildSmsBalanceChart, reportNumber } from "@/lib/sms/reports";

interface SmsUtilizationVisualizationProps {
  selectedYear: string;
  selectedMonth: string;
  serviceId?: string;
}

type GraphPoint = {
  period: string;     // "YYYY" | "YYYY-MM" | "YYYY-MM-DD"
  recharged: number;  // present in API but NOT drawn
  consumed: number;   // bar
  balance: number;    // line
};

type Report = {
  consumed_all_time: number;
  consumed_in_range: number;

  recharged_all_time: number;
  recharged_in_range: number;

  balance_current: number;

  utilization_rate: number; // %
  remaining_rate: number;   // %
};

type ApiResponse = {
  report: Report;
  graph: GraphPoint[];
  meta?: any;
};

const nf = new Intl.NumberFormat("en-US");

export default function SmsUtilizationVisualization({
  selectedYear,
  selectedMonth,
  serviceId = "1",
}: SmsUtilizationVisualizationProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<Highcharts.Chart | null>(null);

  const { data, loading, error, range, refetch } = useSmsReport<ApiResponse>({
    endpoint: "sms-utilization-report", selectedYear, selectedMonth, serviceId,
  });

  const chartPayload = useMemo(() => {
    if (!range) return { categories: [], consumed: [], balance: [], balanceHistoryMismatch: false, consumptionBreakdownMissing: false };
    return buildSmsBalanceChart(data?.graph ?? [], data?.report ?? {}, range);
  }, [data, range]);

  const subtitle = useMemo(() => {
    if (!selectedYear) return "Consumed vs Balance (Yearly)";
    if (selectedYear && !selectedMonth) return `Consumed vs Balance (${selectedYear})`;
    return `Consumed vs Balance (${selectedYear}-${selectedMonth.padStart(2, "0")})`;
  }, [selectedYear, selectedMonth]);

  // cards: recharge shown here only
  const summary = useMemo(() => {
    const r = data?.report;
    return {
      rechargedInRange: reportNumber(r?.recharged_in_range),
      consumedInRange: reportNumber(r?.consumed_in_range),
      balanceCurrent: reportNumber(r?.balance_current),
      utilizationRatePct: reportNumber(r?.utilization_rate),
      remainingRatePct: reportNumber(r?.remaining_rate),
    };
  }, [data]);

  const createChart = () => {
    if (!chartRef.current || typeof window === "undefined") return;

    if (chartInstance.current) {
      chartInstance.current.destroy();
      chartInstance.current = null;
    }

    const { categories, consumed, balance } = chartPayload;

    const options: Highcharts.Options = {
      chart: {
        backgroundColor: "transparent",
        style: { fontFamily: "inherit" },
      },
      title: {
        text: "SMS Utilization (Consumed vs Balance)",
        style: { fontSize: "18px", fontWeight: "600", color: "#374151" },
      },
      subtitle: {
        text: subtitle,
        style: { fontSize: "14px", color: "#6B7280" },
      },
      xAxis: {
        categories,
        crosshair: true,
        labels: {
          style: { color: "#6B7280" },
          rotation: range?.group === "daily" ? -45 : 0,
        },
      },
      yAxis: [
        {
          min: 0,
          title: {
            text: "SMS Units",
            style: { color: "#374151", fontWeight: "600" },
          },
          labels: {
            style: { color: "#6B7280" },
            formatter: function (this: any) {
              return Highcharts.numberFormat(Number(this.value ?? 0), 0);
            },
          },
        },
      ],
      tooltip: {
        shared: true,
        useHTML: true,
        backgroundColor: "rgba(255,255,255,0.96)",
        borderColor: "#E5E7EB",
        borderRadius: 8,
        shadow: true,
        formatter: function (this: any) {
          const idx = Number(this.x ?? 0);
          const label = categories[idx] ?? "";
          const pts = (this.points ?? []) as Array<any>;

          const getVal = (name: string) => {
            const p = pts.find((x) => x?.series?.name === name);
            return reportNumber(p?.y);
          };

          const c = getVal("Consumed");
          const b = getVal("Balance");

          return `
            <div style="padding:8px;">
              <div style="font-weight:600;margin-bottom:8px;color:#374151;">${label}</div>
              <div style="color:#374151;">Consumed: <strong>${c === null ? "Unavailable" : nf.format(c)}</strong></div>
              <div style="color:#374151;">Balance: <strong>${b === null ? "Unavailable" : nf.format(b)}</strong></div>
            </div>
          `;
        },
      },
      plotOptions: {
        column: {
          borderWidth: 0,
          borderRadius: 6,
          pointPadding: 0.18,
          groupPadding: 0.12,
        },
        series: {
          states: { inactive: { opacity: 1 } },
        },
      },
      series: [
        {
          name: "Consumed",
          type: "column",
          data: consumed,
          color: "#F58426",
        },
        {
          name: "Balance",
          type: "line",
          data: balance,
          color: "#3B82F6",
          marker: { enabled: true, radius: 3 },
          lineWidth: 3,
        },
      ],
      credits: { enabled: false },
      legend: {
        align: "center",
        verticalAlign: "bottom",
        itemStyle: { color: "#374151", fontSize: "14px" },
        itemHoverStyle: { color: "#111827" },
      },
    };

    chartInstance.current = Highcharts.chart(chartRef.current, options);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (loading || error || !data) return;

    const t = setTimeout(() => createChart(), 60);
    return () => {
      clearTimeout(t);
      if (chartInstance.current) {
        chartInstance.current.destroy();
        chartInstance.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, error, data, subtitle, chartPayload]);

  const noData =
    !loading &&
    !error &&
    data &&
    (chartPayload.categories.length === 0 ||
      (chartPayload.consumed.every((v) => v === 0) &&
        chartPayload.balance.every((v) => v === null || v === 0)));

  return (
    <div className="border-[1.5px] rounded-3xl p-6 mb-4 bg-white">
      {loading && (
        <div className="flex justify-center items-center h-96">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#FF9800]" />
          <span className="ml-3 text-gray-600">Loading utilization...</span>
        </div>
      )}

      {!loading && error && (
        <Box className="flex justify-center items-center h-96">
          <div className="text-center">
            <div className="text-red-500 mb-2">⚠️ Error loading report</div>
            <div className="text-sm text-gray-600">{error}</div>
            <button
              onClick={refetch}
              className="mt-3 px-4 py-2 bg-[#FF9800] text-white rounded hover:bg-[#F57C00] transition-colors"
            >
              Retry
            </button>
          </div>
        </Box>
      )}

      {!loading && !error && (
        <>
          <div
            ref={chartRef}
            style={{ height: "420px", width: "100%" }}
            suppressHydrationWarning
          />

          {/* Summary Cards (Recharge only here) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
            <div className="bg-green-50 p-4 rounded-lg border border-green-200">
              <div className="text-sm text-green-700 font-medium">Recharged (Selected Period)</div>
              <div className="text-2xl font-bold text-green-800">
                {summary.rechargedInRange === null ? "Unavailable" : nf.format(summary.rechargedInRange)}
              </div>
            </div>

            <div className="bg-orange-50 p-4 rounded-lg border border-orange-200">
              <div className="text-sm text-[#F58426] font-medium">Consumed (Selected Period)</div>
              <div className="text-2xl font-bold text-[#F58426]">
                {summary.consumedInRange === null ? "Unavailable" : nf.format(summary.consumedInRange)}
              </div>
              {!chartPayload.balanceHistoryMismatch && summary.utilizationRatePct !== null && (
                <div className="text-xs text-[#F58426] mt-1">
                  All-time utilization: {summary.utilizationRatePct.toFixed(1)}%
                </div>
              )}
            </div>

            <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
              <div className="text-sm text-blue-700 font-medium">Current Balance</div>
              <div className="text-2xl font-bold text-blue-800">
                {summary.balanceCurrent === null ? "Unavailable" : nf.format(summary.balanceCurrent)}
              </div>
              {!chartPayload.balanceHistoryMismatch && summary.remainingRatePct !== null && (
                <div className="text-xs text-blue-700 mt-1">
                  All-time remaining: {summary.remainingRatePct.toFixed(1)}%
                </div>
              )}
            </div>

           
          </div>
        </>
      )}

      {!loading && !error && chartPayload.balanceHistoryMismatch && (
        <Alert severity="warning" className="mt-4">
          Historical balances are unavailable because the reported history does not reconcile with the current balance.
        </Alert>
      )}

      {!loading && !error && chartPayload.consumptionBreakdownMissing && (
        <Alert severity="info" className="mt-4">
          The consumption total is available, but its breakdown is unavailable for this period.
        </Alert>
      )}

      {noData && (
        <Alert severity="info" className="mt-4">
          No utilization data available for this period.
        </Alert>
      )}
    </div>
  );
}

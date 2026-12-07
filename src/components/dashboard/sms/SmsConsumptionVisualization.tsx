"use client";

import React, { useEffect, useMemo, useRef } from "react";
import Highcharts from "highcharts";
import { Alert, Box } from "@mui/material";
import { useSmsReport } from "./useSmsReport";
import { getSmsGraphRows, getSmsReportPeriods, reportNumber, SMS_MONTH_NAMES, smsPeriodLabel } from "@/lib/sms/reports";

interface SmsConsumptionVisualizationProps {
  selectedYear: string;
  selectedMonth: string;
}

type GraphPoint = {
  period: string;
  consumed: number | string;
};

type Report = {
  consumed_in_range: number | string;
};

type ApiResponse = {
  report: Report;
  graph: GraphPoint[];
};

const nf = new Intl.NumberFormat("en-US");

const SmsConsumptionVisualization: React.FC<SmsConsumptionVisualizationProps> = ({
  selectedYear,
  selectedMonth,
}) => {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<Highcharts.Chart | null>(null);

  const { data, loading, error, range, refetch } = useSmsReport<ApiResponse>({
    endpoint: "sms-utilization-report", selectedYear, selectedMonth, serviceId: "1",
  });

  const processed = useMemo(() => {
    if (!range) return { categories: [], values: [], total: null, peak: null, missingBreakdown: false };
    const periods = getSmsReportPeriods(range);
    const rows = getSmsGraphRows(data?.graph ?? [], range);
    const total = reportNumber(data?.report.consumed_in_range);
    const missingBreakdown = rows.size === 0 && total !== null && total > 0;
    const values = periods.map((period) => missingBreakdown ? null : reportNumber(rows.get(period)?.consumed) ?? 0);
    return {
      categories: periods.map((period) => smsPeriodLabel(period, range.group)),
      values,
      total,
      peak: missingBreakdown ? null : Math.max(0, ...values.map((value) => value ?? 0)),
      missingBreakdown,
    };
  }, [data, range]);

  const getSubtitleText = () => {
    if (!selectedYear) return "Yearly SMS Units Consumed";
    if (!selectedMonth) return `Monthly SMS Units Consumed for ${selectedYear}`;
    return `Daily SMS Units Consumed for ${SMS_MONTH_NAMES[Number(selectedMonth) - 1]} ${selectedYear}`;
  };

  const createChart = () => {
    if (!chartRef.current || typeof window === "undefined") return;

    if (chartInstance.current) {
      chartInstance.current.destroy();
      chartInstance.current = null;
    }

    const options: Highcharts.Options = {
      chart: {
        type: "column",
        backgroundColor: "transparent",
        style: { fontFamily: "inherit" },
      },
      title: {
        text: "SMS Units Consumed",
        style: { fontSize: "18px", fontWeight: "600", color: "#374151" },
      },
      subtitle: {
        text: getSubtitleText(),
        style: { fontSize: "14px", color: "#6B7280" },
      },
      xAxis: {
        categories: processed.categories,
        labels: {
          style: { color: "#6B7280" },
          rotation: selectedMonth ? -45 : 0,
        },
      },
      yAxis: {
        min: 0,
        title: {
          text: "SMS Units",
          style: { color: "#374151", fontWeight: "600" },
        },
        labels: {
          style: { color: "#6B7280" },
          formatter: function () {
            return Highcharts.numberFormat(this.value as number, 0);
          },
        },
      },
      tooltip: {
        backgroundColor: "rgba(255,255,255,0.95)",
        borderColor: "#E5E7EB",
        borderRadius: 8,
        shadow: true,
        useHTML: true,
        formatter: function () {
          const idx = (this.x as number) ?? 0;
          const label = processed.categories[idx] ?? "";
          const value = (this.y as number) ?? 0;

          return `
            <div style="padding:8px;">
              <div style="font-weight:600;margin-bottom:8px;color:#374151;">${label}</div>
              <div style="color:#374151;">
                Units consumed: <strong>${nf.format(value)}</strong>
              </div>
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
        series: { states: { inactive: { opacity: 1 } } },
      },
      series: [
        {
          name: "Units Consumed",
          type: "column",
          data: processed.values.map((v) => ({
            y: v,
            color: v === 0 ? "rgba(245, 132, 38, 0.25)" : "#F58426",
          })),
        },
      ],
      credits: { enabled: false },
      legend: { enabled: false },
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
  }, [processed, loading, error, data, selectedYear, selectedMonth]);

  return (
    <div className="border-[1.5px] rounded-3xl p-6 mb-4 bg-white">
      {loading && (
        <div className="flex justify-center items-center h-96">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#FF9800]"></div>
          <span className="ml-3 text-gray-600">Loading SMS consumption...</span>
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
            style={{ height: "400px", width: "100%" }}
            suppressHydrationWarning={true}
          />

          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
            <div className="bg-orange-50 p-4 rounded-lg border border-orange-200">
              <div className="text-sm text-[#F58426] font-medium">Units Consumed (Selected Period)</div>
              <div className="text-2xl font-bold text-[#F58426]">
                {processed.total === null ? "Unavailable" : nf.format(processed.total)}
              </div>
            </div>

            

            <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
              <div className="text-sm text-blue-600 font-medium">Highest Units Consumed (Single Period)</div>
              <div className="text-2xl font-bold text-blue-700">
                {processed.peak === null ? "Unavailable" : nf.format(processed.peak)}
              </div>
            </div>
          </div>
        </>
      )}

      {!loading && !error && (processed.missingBreakdown || data?.graph?.length === 0) && (
        <Alert severity="info" className="mt-4">
          {processed.missingBreakdown ? "The consumption total is available, but its breakdown is unavailable for this period." : "No consumption data available for this period."}
        </Alert>
      )}
    </div>
  );
};

export default SmsConsumptionVisualization;

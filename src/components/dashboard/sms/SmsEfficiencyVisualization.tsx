"use client";

import React, { useEffect, useMemo, useRef } from "react";
import Highcharts from "highcharts";
import { Alert } from "@mui/material";
import { useSmsReport } from "./useSmsReport";
import { getSmsGraphRows, getSmsReportPeriods, isSmsSuccessful, reportNumber, SMS_MONTH_NAMES, smsPeriodLabel } from "@/lib/sms/reports";

interface SmsEfficiencyVisualizationProps {
  selectedYear: string; 
  selectedMonth: string;
}

type SmsEfficiencyReport = {
  absent_subscriber: number;
  accepted_for_processing: number;
  delivered_to_terminal: number;
  delivery_impossible: number;
  FAILED: number;
  invalid_msisdn: number;
  network_failure: number;
  received_pending_confirmation: number;
  recieved_pending_confirmation: number;
  sendername_blacklisted: number;
  success: number;
  SUCCESS: number;

  successful: number;
  failed: number;
  total: number;
  success_rate: number;
};

type SmsEfficiencyGraphPoint = {
  period: string;

  absent_subscriber?: number;
  accepted_for_processing?: number;
  delivered_to_terminal?: number;
  delivery_impossible?: number;
  FAILED?: number;
  invalid_msisdn?: number;
  network_failure?: number;
  received_pending_confirmation?: number;
  recieved_pending_confirmation?: number;
  sendername_blacklisted?: number;
  success?: number;
  SUCCESS?: number;

  successful?: number;
  failed?: number;
  total?: number;
  success_rate?: number;
};

type ApiResponse = {
  report: SmsEfficiencyReport;
  graph: SmsEfficiencyGraphPoint[];
  meta?: any;
};

const SmsEfficiencyVisualization: React.FC<SmsEfficiencyVisualizationProps> = ({
  selectedYear,
  selectedMonth,
}) => {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<Highcharts.Chart | null>(null);

  const { data: apiData, loading, error, range, refetch } = useSmsReport<ApiResponse>({
    endpoint: "sms-efficiency-report", selectedYear, selectedMonth,
  });

  const getMonthName = (month: string) => {
    const idx = parseInt(month, 10) - 1;
    return SMS_MONTH_NAMES[idx] ?? "";
  };

  const STATUS_SERIES = useMemo(
    () => [
      { key: "absent_subscriber", label: "AbsentSubscriber" },
      { key: "accepted_for_processing", label: "Accepted for processing" },
      { key: "delivered_to_terminal", label: "DeliveredToTerminal" },
      { key: "delivery_impossible", label: "DeliveryImpossible" },
      { key: "FAILED", label: "FAILED" },
      { key: "invalid_msisdn", label: "InvalidMsisdn" },
      { key: "network_failure", label: "Network Failure" },
      { key: "received_pending_confirmation", label: "Received Pending Confirmation" },
      { key: "recieved_pending_confirmation", label: "Recieved Pending Confirmation" },
      { key: "sendername_blacklisted", label: "SenderName Blacklisted" },
      { key: "success", label: "Success" },
      { key: "SUCCESS", label: "SUCCESS" },
    ],
    []
  );

  const chartPayload = useMemo(() => {
    const periods = range ? getSmsReportPeriods(range) : [];
    const rows = range ? getSmsGraphRows(apiData?.graph ?? [], range) : new Map<string, SmsEfficiencyGraphPoint>();
    const missingBreakdown = rows.size === 0 && (reportNumber(apiData?.report.total) ?? 0) > 0;
    const seriesMap: Record<string, (number | null)[]> = {};
    STATUS_SERIES.forEach((status) => {
      seriesMap[status.key] = periods.map((period) => missingBreakdown ? null : reportNumber(rows.get(period)?.[status.key as keyof SmsEfficiencyGraphPoint]) ?? 0);
    });
    return { categories: range ? periods.map((period) => smsPeriodLabel(period, range.group)) : [], periodRows: periods.map((period) => rows.get(period)), seriesMap, missingBreakdown };
  }, [apiData, STATUS_SERIES, range]);

  const subtitle = useMemo(() => {
    if (!selectedYear) return "Yearly Efficiency Overview";
    if (selectedYear && !selectedMonth) return `Monthly Efficiency for ${selectedYear}`;
    return `Daily Efficiency for ${getMonthName(selectedMonth)} ${selectedYear}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYear, selectedMonth]);

  const summary = useMemo(() => {
    const r = apiData?.report;
    return {
      successful: reportNumber(r?.successful) ?? 0,
      failed: reportNumber(r?.failed) ?? 0,
      total: reportNumber(r?.total) ?? 0,
      successRate: reportNumber(r?.success_rate) ?? 0,
    };
  }, [apiData]);

  const createChart = () => {
    if (!chartRef.current || typeof window === "undefined") return;

    if (chartInstance.current) {
      chartInstance.current.destroy();
      chartInstance.current = null;
    }

    const { categories, seriesMap } = chartPayload;

    const series: Highcharts.SeriesOptionsType[] = STATUS_SERIES.map((s) => ({
      name: s.label,
      type: "column",
      data: (seriesMap[s.key] || []).map((v) => v),
    }));

    const options: Highcharts.Options = {
      chart: {
        type: "column",
        backgroundColor: "transparent",
        style: { fontFamily: "inherit" },
      },
      title: {
        text: "SMS Delivery Status Breakdown",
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
          rotation: selectedMonth ? -45 : 0,
        },
      },
      yAxis: {
        min: 0,
        title: {
          text: "Number of Messages",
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
        shared: true,
        useHTML: true,
        backgroundColor: "rgba(255,255,255,0.96)",
        borderColor: "#E5E7EB",
        borderRadius: 8,
        shadow: true,
        formatter: function () {
          const points = this.points || [];
          const idx = this.x as number;
          const label = categories[idx] ?? "";

          let total = 0;
          const counts: { name: string; y: number; color: string }[] = [];

          points.forEach((p) => {
            const y = (p.y as number) || 0;
            total += y;
            counts.push({
              name: p.series.name,
              y,
              color: (p.series.color as string) || "#999",
            });
          });


          // Use API totals so descriptions without a chart series still count.
          const row = chartPayload.periodRows[idx];
          total = reportNumber(row?.total) ?? total;
          const successful = reportNumber(row?.successful) ?? counts
            .filter((c) => isSmsSuccessful(c.name))
            .reduce((a, b) => a + b.y, 0);
          const failed = total - successful;
          const rate = total > 0 ? (successful / total) * 100 : 0;

          let t = `<div style="padding:8px;">`;
          t += `<div style="font-weight:600;margin-bottom:8px;color:#374151;">${label}</div>`;

          // show top statuses first
          const sorted = counts.slice().sort((a, b) => b.y - a.y);

          if (total === 0) {
            t += `<div style="color:#6B7280;font-style:italic;">No message data for this period</div>`;
          } else {
            sorted.forEach((c) => {
              if (c.y === 0) return;
              t += `<div style="margin:4px 0; display:flex; align-items:center;">`;
              t += `<span style="display:inline-block;width:10px;height:10px;background:${c.color};border-radius:2px;margin-right:8px;"></span>`;
              t += `<span style="color:#374151;">${c.name}: <strong>${Highcharts.numberFormat(c.y, 0)}</strong></span>`;
              t += `</div>`;
            });

            t += `<div style="margin-top:8px;padding-top:8px;border-top:1px solid #E5E7EB;">`;
            t += `<div style="color:#374151;"><strong>Total:</strong> ${Highcharts.numberFormat(total, 0)}</div>`;
            t += `<div style="color:#374151;"><strong>Successful:</strong> ${Highcharts.numberFormat(successful, 0)}</div>`;
            t += `<div style="color:#374151;"><strong>Failed:</strong> ${Highcharts.numberFormat(failed, 0)}</div>`;
            t += `<div style="color:#374151;font-weight:600;margin-top:4px;">Success Rate: ${rate.toFixed(1)}%</div>`;
            t += `</div>`;
          }

          t += `</div>`;
          return t;
        },
      },
      plotOptions: {
        column: {
          stacking: "normal",
          borderWidth: 0,
          borderRadius: 6,
          groupPadding: 0.12,
          pointPadding: 0.05,
        },
        series: {
          states: { inactive: { opacity: 1 } },
        },
      },
      series,
      credits: { enabled: false },
      legend: {
        align: "center",
        verticalAlign: "bottom",
        borderWidth: 0,
        itemStyle: { color: "#374151", fontSize: "12px" },
      },
    };

    chartInstance.current = Highcharts.chart(chartRef.current, options);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!apiData || loading || error) return;

    const t = setTimeout(() => createChart(), 60);

    return () => {
      clearTimeout(t);
      if (chartInstance.current) {
        chartInstance.current.destroy();
        chartInstance.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiData, loading, error, chartPayload, selectedYear, selectedMonth]);

  return (
    <div className="border-[1.5px] rounded-3xl p-6 mb-4 bg-white">
      {loading && (
        <div className="flex justify-center items-center h-96">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#FF9800]" />
          <span className="ml-3 text-gray-600">Loading SMS efficiency...</span>
        </div>
      )}

      {error && (
        <div className="flex justify-center items-center h-96">
          <div className="text-center">
            <div className="text-red-500 mb-2">⚠️ Error loading data</div>
            <div className="text-sm text-gray-600">{error}</div>
            <button
              onClick={refetch}
              className="mt-3 px-4 py-2 bg-[#FF9800] text-white rounded hover:bg-[#F57C00] transition-colors"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {!loading && !error && (
        <div
          ref={chartRef}
          style={{ height: "420px", width: "100%" }}
          suppressHydrationWarning={true}
        />
      )}

      {!loading && !error && apiData && (chartPayload.missingBreakdown || apiData.graph.length === 0) && (
        <Alert severity="info" className="mt-4">
          {chartPayload.missingBreakdown ? "Message totals are available, but their breakdown is unavailable for this period." : "No SMS delivery data available for this period."}
        </Alert>
      )}

      {/* Summary Cards */}
      {!loading && !error && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6">
          <div className="bg-orange-50 p-4 rounded-lg border border-orange-200">
            <div className="text-sm text-[#F58426] font-medium">Successful</div>
            <div className="text-2xl font-bold text-[#F58426]">
              {Highcharts.numberFormat(summary.successful, 0)}
            </div>
          </div>

          <div className="bg-red-50 p-4 rounded-lg border border-red-200">
            <div className="text-sm text-red-600 font-medium">Failed</div>
            <div className="text-2xl font-bold text-red-700">
              {Highcharts.numberFormat(summary.failed, 0)}
            </div>
          </div>

          <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
            <div className="text-sm text-gray-600 font-medium">Total Messages</div>
            <div className="text-2xl font-bold text-gray-700">
              {Highcharts.numberFormat(summary.total, 0)}
            </div>
          </div>

          <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
            <div className="text-sm text-blue-600 font-medium">Success Rate</div>
            <div className="text-2xl font-bold text-blue-700">
              {Number(summary.successRate).toFixed(1)}%
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SmsEfficiencyVisualization;

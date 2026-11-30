"use client";

import React, { useEffect, useState } from "react";
import { DataGrid, GridToolbar } from "@mui/x-data-grid";
import { format, parseISO } from "date-fns";

import { getSmsPayments } from "@/app/api/actions/payments/payments";
import { filterSmsPayments, getAllSmsPayments, smsPaymentError } from "@/app/api/actions/payments/sms";
import PeakSearch from "@/components/search/search";
import DownloadAllButton from "@/components/button/DownloadAllButton";

// const maskPhone = (phone) =>
//   phone && phone.length > 5
//     ? phone.slice(0, 2) + "*".repeat(phone.length - 5) + phone.slice(-3)
//     : phone;

export default function SmsPaymentsPage() {
  const org_id =
    typeof window !== "undefined"
      ? localStorage.getItem("selectedAccountId")
      : null;

  const [payments, setPayments] = useState([]);
  const [pageInfo, setPageInfo] = useState({ page: 0, pageSize: 10 });
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState({});
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  const columns = [
    { field: "id", headerName: "Payment ID", flex: 1, minWidth: 110 },
    { field: "request_id", headerName: "Reference", flex: 1, minWidth: 240 },
    { field: "package", headerName: "Package", flex: 1, minWidth: 160 },
    { field: "units", headerName: "SMS Units", flex: 1, minWidth: 110 },

    { field: "created_at", headerName: "Created At", flex: 1, minWidth:150,
        valueFormatter: (params) => {
          try {
            const date = parseISO(params);
            return format(date, "yyyy-MM-dd HH:mm");
          } catch (error) {
            return "Invalid Date";
          }
        }, },

    {
      field: "status",
      headerName: "Status",
      flex: 1,
      minWidth: 120,
      renderCell: ({ value }) => {
        const color =
          value === "SUCCESS" ? "green" : value === "FAILED" ? "red" : "black";
        return <span style={{ color }}>{value}</span>;
      },
    },
    { field: "amount", headerName: "Amount (KES)", flex: 1, minWidth: 130 },

    { field: "msisdn", headerName: "Phone", flex: 1, minWidth: 100 },
    // {
    //   field: "msisdn",
    //   renderHeader: () => (
    //     <div style={{ display: "flex", alignItems: "center" }}>
    //       <span style={{ marginRight: 4 }}>Phone Number</span>
    //       <IconButton
    //         size="small"
    //         onClick={() => setHidePhone((h) => !h)}
    //         title={hidePhone ? "Show" : "Hide"}
    //       >
    //         {hidePhone ? (
    //           <VisibilityIcon fontSize="small" />
    //         ) : (
    //           <VisibilityOffIcon fontSize="small" />
    //         )}
    //       </IconButton>
    //     </div>
    //   ),
    //   flex: 1,
    //   minWidth: 180,
    //   renderCell: ({ value }) => (hidePhone ? maskPhone(value) : value),
    // },

    {
      field: "status_desc",
      headerName: "Status Description",
      flex: 1,
      minWidth: 200,
    },
  ];

  const filterOptions = [
    { value: "ilike__package", label: "Package" },
    { value: "eq__status", label: "Status" },
    { value: "ilike__msisdn", label: "Phone" },
    { value: "gte__amount", label: "Amount ≥" },
  ];

  const fetchAllPayments = async () => {
    try {
      const rows = filterSmsPayments(await getAllSmsPayments(org_id), search);
      return rows.map((p) => ({
      "Payment ID": p.id,
      Reference: p.request_id,
      "Date Created": p.created_at,
      Package: p.package,
      "SMS Units": p.units,
      Amount: p.amount,
      msisdn: p.msisdn,
      Status: p.status,
      "Status Description": p.status_desc,
      }));
    } catch (failure) {
      setError(smsPaymentError(failure));
      return [];
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    if (!org_id) {
      setError("Select an account to view payment history.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    getSmsPayments(org_id, pageInfo.page + 1, pageInfo.pageSize, search, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res.errors) {
          setError(res.errors._error);
          setPayments([]);
          setTotal(0);
        } else {
          setPayments(res.data);
          setTotal(res.count);
        }
      })
      .catch((failure) => { if (!controller.signal.aborted) setError(smsPaymentError(failure)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [org_id, pageInfo, search, refresh]);

  useEffect(() => {
    const update = () => setRefresh((value) => value + 1);
    window.addEventListener("sms-payment-updated", update);
    return () => window.removeEventListener("sms-payment-updated", update);
  }, []);

  return (
    <div className="lg:ml-64 p-4">
      {/* Header + Search */}
      <div className="flex flex-col md:flex-row items-center justify-between">
        <p className="mt-4 font-medium text-lg">All Payments</p>
        <div className="md:ml-auto flex flex-col md:flex-row space-y-4 md:space-y-0 md:space-x-4">
          <PeakSearch
            filterOptions={filterOptions}
            selectedFilter=""
            onSearch={(filter, value) => { setPageInfo((value) => ({ ...value, page: 0 })); setSearch({ [filter]: value }); }}
            onClearSearch={() => { setPageInfo((value) => ({ ...value, page: 0 })); setSearch({}); }}
          />
        </div>
      </div>

      {error && <div role="alert" className="mt-4 flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"><p>{error}</p><button type="button" onClick={() => setRefresh((value) => value + 1)} className="shrink-0 font-medium underline">Try again</button></div>}

      {/* DataGrid */}
      <div className="mt-4" style={{ width: "100%" }}>
        <DataGrid
          getRowId={(row) => row.id}

          rows={payments}
          columns={columns}
          loading={loading}
          rowCount={total}
          paginationMode="server"
          paginationModel={pageInfo}
          onPaginationModelChange={setPageInfo}

          initialState={{
            sorting: {
              sortModel: [{ field: "created_at", sort: "desc" }],
            },
          }}

          sx={{
            "& .MuiDataGrid-columnHeader": { backgroundColor: "#F1F2F3" },
            "&.MuiDataGrid-root": { border: "none" },
          }}
          slots={{
            toolbar: () => (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: 8,
                }}
              >
                <GridToolbar />
                <DownloadAllButton
                  fetchAllData={fetchAllPayments}
                  filename="payments_data.csv"
                />
              </div>
            ),
          }}
        />
      </div>
    </div>
  );
}

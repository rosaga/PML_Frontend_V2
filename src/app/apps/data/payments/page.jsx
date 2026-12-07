"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { DataGrid, GridToolbar } from "@mui/x-data-grid";
import { format, parseISO } from "date-fns";

import { getPayments, getAllPayments, paymentErrorMessage } from "@/app/api/actions/payments/payments";
import { useActiveOrganization } from "@/lib/airtime/useOrganizationQuery";
import { getActiveOrganizationId } from "@/lib/airtime/organization";
import { paymentUserId } from "@/lib/payments/checkout";
import usePaymentAccess from "@/lib/payments/usePaymentAccess";
import PeakSearch from "@/components/search/search";
import DownloadAllButton from "@/components/button/DownloadAllButton";

// const maskPhone = (phone) =>
//   phone && phone.length > 5
//     ? phone.slice(0, 2) + "*".repeat(phone.length - 5) + phone.slice(-3)
//     : phone;

function PaymentsTable({ org_id }) {
  const access = usePaymentAccess();
  const userId = paymentUserId();
  const [error, setError] = useState("");
  const exportRequest = useRef(null);
  useEffect(() => () => exportRequest.current?.abort(), [org_id, userId]);
  const [payments, setPayments] = useState([]);
  const [pageInfo, setPageInfo] = useState({ page: 0, pageSize: 10 });
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState({});

  const columns = [
    { field: "id", headerName: "Payment ID", flex: 1, minWidth: 110 },
    { field: "request_id", headerName: "Reference", flex: 1, minWidth: 230 },
    { field: "service", headerName: "Service", flex: 1, minWidth: 100 },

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
    { field: "amount", headerName: "Amount", flex: 1, minWidth: 100 },

    { field: "MSISDN", headerName: "Phone", flex: 1, minWidth: 100 },
    // {
    //   field: "MSISDN",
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
    { value: "ilike__MSISDN", label: "Phone" },
    { value: "gte__amount", label: "Amount ≥" },
  ];

  useEffect(() => {
    const controller = new window.AbortController();
    const current = () => !controller.signal.aborted && getActiveOrganizationId() === org_id && paymentUserId() === userId;
    setPayments([]);
    setTotal(0);
    setError("");
    if (!org_id || access.loading) { setLoading(!!org_id); return () => controller.abort(); }
    if (!access.canRead) {
      setLoading(false);
      setError(access.error || "You need finance:read permission to view this organization's payments.");
      return () => controller.abort();
    }
    setLoading(true);
    getPayments(org_id, pageInfo.page + 1, pageInfo.pageSize, search, controller.signal).then((response) => {
      if (!current()) return;
      if (response.errors) setError(response.errors._error);
      else { setPayments(response.data); setTotal(response.count); }
    }).catch((failure) => { if (current()) setError(paymentErrorMessage(failure)); })
      .finally(() => { if (current()) setLoading(false); });
    return () => controller.abort();
  }, [org_id, userId, pageInfo, search, access.loading, access.canRead, access.error]);

  const fetchAllPayments = async () => {
    if (!access.canRead) return [];
    exportRequest.current?.abort();
    const controller = new window.AbortController();
    exportRequest.current = controller;
    try {
      const rows = await getAllPayments(org_id, search, controller.signal);
      if (controller.signal.aborted || getActiveOrganizationId() !== org_id || paymentUserId() !== userId) return [];
      return rows.map((payment) => ({
        "Payment ID": payment.id, Reference: payment.request_id, Service: payment.service,
        "Date Created": payment.created_at, Package: payment.package, Amount: payment.amount,
        MSISDN: payment.MSISDN, Status: payment.status, "Status Description": payment.status_desc,
      }));
    } catch (failure) {
      if (!controller.signal.aborted && getActiveOrganizationId() === org_id && paymentUserId() === userId) setError(paymentErrorMessage(failure));
      return [];
    }
  };

  return (
    <div className="lg:ml-64 p-4">
      <p className="my-4 text-sm text-gray-600">Paystack checkouts remain pending until payment confirmation is available. Review this history before starting another payment.</p>
      {!org_id && <p role="alert" className="mb-4 text-sm text-red-600">Select an organization to view payments. <Link href="/user-orgs" className="underline">Choose an account</Link></p>}
      {error && <p role="alert" className="mb-4 text-sm text-red-600">{error} {/sign in/i.test(error) && <Link href="/signin" className="underline">Sign in</Link>}</p>}
      {/* Header + Search */}
      <div className="flex flex-col md:flex-row items-center justify-between">
        <p className="mt-4 font-medium text-lg">All Payments</p>
        <div className="md:ml-auto flex flex-col md:flex-row space-y-4 md:space-y-0 md:space-x-4">
          <PeakSearch
            filterOptions={filterOptions}
            selectedFilter=""
            onSearch={(filter, value) => setSearch({ [filter]: value })}
            onClearSearch={() => setSearch({})}
          />
        </div>
      </div>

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

export default function PaymentsPage() {
  const orgId = useActiveOrganization();
  return <PaymentsTable key={`${orgId || "no-organization"}:${paymentUserId() || "no-user"}`} org_id={orgId} />;
}

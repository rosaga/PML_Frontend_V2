"use client";

import React, { useCallback, useState } from "react";
import { DataGrid, GridToolbar } from "@mui/x-data-grid";
import AddIcon from "@mui/icons-material/Add";
import PeakButton from "../button/button";
import PeakSearch from "../search/search";
import CreateAirtimeCampaignModal from "../modal/createAirtimeCampaign";
import { GetAirtimeCampaigns } from "@/app/api/actions/airtimeReward/airtimeBulk";
import { useOrganizationQuery } from "@/lib/airtime/useOrganizationQuery";
import { useAirtimeAccess } from "@/lib/airtime/useAirtimeAccess";
import { campaignRecurrence, savedCampaignStart } from "@/lib/airtime/campaign";

const filterOptions = [
  { value: "ilike__name", label: "Name" },
  { value: "ilike__created_by", label: "Created By" },
  { value: "eq__airtime_amount", label: "Airtime Amt (KES)" },
];

export default function AirtimeCampaignsTable() {
  const access = useAirtimeAccess();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchParams, setSearchParams] = useState({});
  const [paginationModel, setPaginationModel] = useState({ pageSize: 20, page: 0 });
  const load = useCallback(async (orgId) => (await GetAirtimeCampaigns(orgId, paginationModel.page + 1, paginationModel.pageSize, searchParams)).data, [paginationModel.page, paginationModel.pageSize, searchParams]);
  const query = useOrganizationQuery(load, { enabled: access.canRead, events: "airtime-campaigns-updated" });
  const search = (filter, value) => { setPaginationModel((previous) => ({ ...previous, page: 0 })); setSearchParams(filter ? { [filter]: value } : {}); };
  const columns = [
    { field: "id", headerName: "ID", width: 80 },
    { field: "name", headerName: "Campaign Name", flex: 1, minWidth: 200 },
    { field: "group", headerName: "Group Name", minWidth: 160, valueGetter: (group) => group?.name || "—" },
    { field: "airtime_amount", headerName: "KES per recipient", minWidth: 150 },
    { field: "contacts_count", headerName: "Recipients", minWidth: 110 },
    { field: "scheduled", headerName: "Saved start (with timezone)", minWidth: 280, valueFormatter: savedCampaignStart },
    { field: "recurrence", headerName: "Saved recurrence", minWidth: 320, valueGetter: (_value, row) => campaignRecurrence(row) },
    { field: "created_at", headerName: "Created at", minWidth: 240, valueFormatter: savedCampaignStart },
    { field: "created_by", headerName: "Created by", minWidth: 200 },
  ];

  return <>
    {isModalOpen && access.canSend && <CreateAirtimeCampaignModal closeModal={() => setIsModalOpen(false)} />}
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <p className="mt-4 text-lg font-medium">All Airtime Campaigns</p>
      <div className="flex flex-wrap gap-3">
        {access.canRead && <>
          <PeakSearch filterOptions={filterOptions} selectedFilter="" onSearch={search} onClearSearch={() => search()} />
          <button type="button" className="rounded border px-3 text-sm" onClick={query.refresh} disabled={query.loading}>Refresh campaigns</button>
        </>}
        {access.canSend && <PeakButton buttonText="Create Campaign" icon={AddIcon} className="rounded bg-[#090A29] px-3 text-sm text-white" onClick={() => setIsModalOpen(true)} />}
      </div>
    </div>
    <p className="mt-2 text-sm text-gray-600">Campaigns send a fixed amount per group member. The saved start is the campaign’s original schedule; delivery results appear in Rewards.</p>
    {!access.orgId ? <p role="alert">Select an organization first.</p> : access.loading ? <p role="status">Checking airtime permissions…</p> : access.error ? <p role="alert" className="text-red-600">{access.error} <button type="button" className="underline" onClick={access.refresh}>Refresh permissions</button></p> : !access.canRead && <p role="alert">You need airtime_rewards:read permission to view campaigns.</p>}
    {query.error && <p role="alert" className="text-red-600">{query.error}</p>}
    {access.canRead && <div className="mt-4 w-full">
      <DataGrid rows={query.data?.data || []} columns={columns} loading={query.loading} autoHeight paginationModel={paginationModel} onPaginationModelChange={setPaginationModel} rowCount={query.data?.count || 0} pageSizeOptions={[10, 20, 50]} paginationMode="server" sx={{ "& .MuiDataGrid-columnHeader": { backgroundColor: "#F1F2F3" }, "&.MuiDataGrid-root": { border: "none" } }} slots={{ toolbar: GridToolbar }} />
    </div>}
  </>;
}

import React, { useState, useCallback } from "react";
import { DataGrid, GridToolbar } from "@mui/x-data-grid";
import PeakButton from "../button/button";
import AddIcon from "@mui/icons-material/Add";
import PeakSearch from "../search/search";
import { useOrganizationQuery } from "@/lib/airtime/useOrganizationQuery";
import { useAirtimeAccess } from "@/lib/airtime/useAirtimeAccess";
import { refreshOrganization, getActiveOrganizationId } from "@/lib/airtime/organization";
import SendAirtimeRewardModal from "../modal/sendAirtimeReward"
import SendAirtimeBatchRewardsModal from "../modal/sendBatchAirtimeRewards"
import { format,parseISO } from "date-fns";
import { GetAirtimeRewards } from "../../app/api/actions/airtimeReward/airtimeReward"
import DownloadAllButton from "../button/DownloadAllButton";
import IconButton from "@mui/material/IconButton";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";

const AirtimeRewardsTable = () => {
    const access = useAirtimeAccess();

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isModalOpen1, setIsModalOpen1] = useState(false);
    const [searchParams, setSearchParams] = useState({});
    const [hidePhone, setHidePhone] = useState(true);


  const openModal = () => {
    setIsModalOpen(true);
  };

  const openModal1 = () => {
    setIsModalOpen1(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setIsModalOpen1(false);
  };

  const filterOptions = [
    { value: "ilike__created_by", label: "Created By" },
    { value: "eq__status", label: "Status" },
    { value: "ilike__mobile_no", label: "Phone" },
    { value: "eq__airtime_amount", label: "Airtime Amount (KES)" },
  ];

  const handleSearch = (filter, value) => {
    setPaginationModel((previous) => ({ ...previous, page: 0 }));
    setSearchParams({ [filter]: value });
  };

  const handleClearSearch = () => {
    setPaginationModel((previous) => ({ ...previous, page: 0 }));
    setSearchParams({});
  };

    // mask phone number function
    const maskPhone = (phone) => {
      if (phone && phone.length > 5) {
        return phone.slice(0, 2) + "*".repeat(phone.length - 5) + phone.slice(-3);
      }
      return phone;
    };

  const columns= [
    { field: "id", headerName: "Request ID", flex: 1, minWidth: 100 },
    { field: "created_at", headerName: "Date Created", flex: 1, minWidth: 150, 
    valueFormatter: (params) => {
      try {
        const date = parseISO(params);
        return format(date, "yyyy-MM-dd HH:mm");
      } catch (error) {
        return "Invalid Date";
      }
    },
   },
    { field: "airtime_amount", headerName: "Airtime Amount", flex: 1, minWidth: 150 },
    {
      field: "mobile_no",
      renderHeader: () => (
        <div style={{ display: "flex", alignItems: "center" }}>
          <span style={{ marginRight: 4 }}>Phone Number</span>
          <IconButton
            size="small"
            onClick={() => setHidePhone(!hidePhone)}
            title={hidePhone ? "Show Phone Number" : "Hide Phone Number"}
          >
            {hidePhone ? <VisibilityIcon fontSize="small" /> : <VisibilityOffIcon fontSize="small" />}
          </IconButton>
        </div>
      ),
      flex: 1,
      minWidth: 200,
      renderCell: (params) => {
        const phone = params.value || "";
        return hidePhone ? maskPhone(phone) : phone;
      },
    },
    {
      field: "status",
      headerName: "Status ID",
      flex: 1,
      minWidth: 150,
      renderCell: (params) => {
        const getColor = (status) => {
          switch (status) {
            case "SUCCESS":
              return "green";
            case "FAILED":
              return "red";
            default:
              return "black"; // Default color if needed
          }
        };

        return (
          <span style={{ color: getColor(params.value) }}>{params.value}</span>
        );
      },
    },
    {
      field: 'status_desc',
      headerName: 'Status Description',
      flex: 1,
      minWidth: 200,
    },
    { field: "created_by", headerName: "Created By", flex: 1, minWidth: 150 },
  ];
  const [paginationModel, setPaginationModel] = React.useState({
    pageSize: 10,
    page: 0,
  });


  const load = useCallback(async (id) => {
    const response = await GetAirtimeRewards(id, paginationModel.page + 1, paginationModel.pageSize, searchParams);
    if (response.errors) throw new Error(response.errors._error);
    if (!Array.isArray(response.data?.data)) throw new Error("Unable to load airtime history.");
    return response.data;
  }, [paginationModel.page, paginationModel.pageSize, searchParams]);
  const query = useOrganizationQuery(load, { enabled: access.canRead, events: "airtime-updated", pollInterval: 30000 });
  const org_id = query.orgId;
  const rewards = (query.data?.data || []).map((item) => ({ ...item, mobile_no: item.contact?.mobile_no || item.msisdn || "" }));

  const fetchAllRewards = async () => {
    if (!access.canRead || !org_id) return [];
    try {
      const res = await GetAirtimeRewards(org_id, 1, query.data?.count || 20, searchParams);
      if (getActiveOrganizationId() !== org_id) return [];
      if (!res.errors) {
        return res.data.data.map((item) => ({
          "Request ID": item.id,
          "Date Created": item.created_at,
          "Airtime Amount": item.airtime_amount,
          "Phone Number": item.contact?.mobile_no || item.msisdn || "",
          Status: item.status,
          "Status Description": item.status_desc,
          "Created By": item.created_by,
        }));
      }
    } catch (err) {
      console.error(err);
      return [];
    }
  };

  return (
    <>
      {isModalOpen && access.canSend && <SendAirtimeRewardModal closeModal={closeModal} />}
      {isModalOpen1 && access.canSend && <SendAirtimeBatchRewardsModal closeModal={closeModal} />}
      <div className="flex flex-col md:flex-row items-center justify-between">
        <p className="mt-4 font-medium text-lg">All Airtime Rewards</p>
        <div className="md:ml-auto flex flex-col md:flex-row space-y-4 md:space-y-0 md:space-x-4">
          {access.canRead && <><PeakSearch filterOptions={filterOptions} selectedFilter="" onSearch={handleSearch} onClearSearch={handleClearSearch}/>
          <button type="button" className="rounded border px-3 text-sm" disabled={query.loading} onClick={() => refreshOrganization(org_id)}>Refresh history and balance</button></>}
          {access.canSend && <><PeakButton
            buttonText="Send Airtime Reward"
            icon={AddIcon}
            className="bg-orange-400 text-gray-100 text-sm rounded-[2px] px-2 shadow-sm outline-none"
            onClick={openModal}
          />
          <PeakButton
            buttonText="Send CSV Rewards"
            icon={AddIcon}
            className="bg-[#090A29] text-gray-100 text-sm rounded-[2px] px-2 shadow-sm outline-none"
            onClick={openModal1}
          /></>}
        </div>
      </div>

      {!access.orgId ? <p role="alert">Select an organization first.</p> : access.loading ? <p role="status">Checking airtime permissions…</p> : access.error ? <p role="alert" className="text-red-600">{access.error} <button type="button" className="underline" onClick={access.refresh}>Refresh permissions</button></p> : !access.canRead && <p role="alert">You need airtime_rewards:read permission to view dispatch history.</p>}
      {query.error && <p role="alert" className="text-red-500">{query.error}</p>}
      {access.canRead && <div className="mt-4">
        <div style={{ width: "100%" }}>
          <DataGrid
            rows={rewards}
            columns={columns}
            loading={query.loading}
            paginationModel={paginationModel}
            onPaginationModelChange={setPaginationModel}
            rowCount={query.data?.count || 0}
            paginationMode="server"
            autoHeight
            pageSizeOptions={[10, 20, 50]}
            sx={{
              "& .MuiDataGrid-columnHeader": {
                backgroundColor: "#F1F2F3",
              },
              "&.MuiDataGrid-root": {
                border: "none",
              },
            }}
            slots={{
              toolbar: () => (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px" }}>
                  <GridToolbar />
                  <DownloadAllButton fetchAllData={fetchAllRewards} filename="rewards_data.csv" />
                </div>
              ),
            }}
          />
        </div>
      </div>}
    </>
  );
};

export default AirtimeRewardsTable;

"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import { saveAs } from "file-saver";
import { contactsUpload } from "@/app/api/actions/contact/contact";
import { ToastContainer, toast } from "react-toastify";

const CSV_CHECKER_URL =
  process.env.NEXT_PUBLIC_CSV_CHECKER_URL || "https://csv-checker.netlify.app/";

const CSV_CHECKER_ORIGIN = new URL(CSV_CHECKER_URL).origin;

const NewGroupModal = ({ closeModal, successActionLabel, onSuccessAction, organizationId }) => {
  const router = useRouter();
  const pathname = usePathname();
  const [, , service = ""] = pathname.split("/");

  const org_id = organizationId ?? (typeof window === "undefined" ? null : localStorage.getItem("selectedAccountId"));

  const [groupName, setGroupName] = useState("");
  const [csvFile, setCsvFile] = useState(null);
  const [description, setDescription] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [duplicates, setDuplicates] = useState([]);
  const [invalidPhoneNumbers, setInvalidPhoneNumbers] = useState([]);
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  const [isCsvCheckerOpen, setIsCsvCheckerOpen] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSendingToChecker, setIsSendingToChecker] = useState(false);

  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState("");

  const progressTimerRef = useRef(null);
  const progressHasRealUpdatesRef = useRef(false);

  const checkerIframeRef = useRef(null);
  const csvFileRef = useRef(null);
  const readyTimeoutRef = useRef(null);

  useEffect(() => {
    csvFileRef.current = csvFile;
  }, [csvFile]);

  const clearReadyTimeout = useCallback(() => {
    if (readyTimeoutRef.current) {
      window.clearTimeout(readyTimeoutRef.current);
      readyTimeoutRef.current = null;
    }
  }, []);

  const stopSimulatedProgress = useCallback(() => {
    if (progressTimerRef.current) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
  }, []);

  const startSimulatedProgress = useCallback(
    (from = 30, to = 95) => {
      stopSimulatedProgress();
      progressHasRealUpdatesRef.current = false;

      setUploadProgress((p) => (p < from ? from : p));

      progressTimerRef.current = window.setInterval(() => {
        setUploadProgress((prev) => {
          if (progressHasRealUpdatesRef.current) return prev;
          if (prev >= to) return prev;

          const remaining = to - prev;
          const step = remaining > 20 ? 2 : remaining > 8 ? 1 : 1;
          return Math.min(to, prev + step);
        });
      }, 450);
    },
    [stopSimulatedProgress]
  );

  const setRealUploadPercent = useCallback(
    (pct0to100) => {
      progressHasRealUpdatesRef.current = true;
      stopSimulatedProgress();

      const clamped = Math.max(0, Math.min(100, Number(pct0to100) || 0));

      const mapped = 30 + Math.round((clamped / 100) * 65);
      setUploadProgress(Math.max(30, Math.min(95, mapped)));
    },
    [stopSimulatedProgress]
  );

  const closeCsvChecker = useCallback(() => {
    clearReadyTimeout();
    setIsSendingToChecker(false);
    setIsCsvCheckerOpen(false);
  }, [clearReadyTimeout]);

  const handleProceedToCsvChecker = () => {
    if (!csvFileRef.current) {
      toast.error("Please select a CSV file first.");
      return;
    }

    setIsCsvCheckerOpen(true);
    clearReadyTimeout();

    readyTimeoutRef.current = window.setTimeout(() => {
      toast.error("CSV Checker didn’t respond. Please try again.");
      readyTimeoutRef.current = null;
    }, 12000);

    window.setTimeout(() => {
      try {
        const iframeWin = checkerIframeRef.current?.contentWindow;
        if (!iframeWin) return;

        iframeWin.postMessage(
          { type: "CSV_PARENT_INIT", parentOrigin: window.location.origin },
          CSV_CHECKER_ORIGIN
        );
      } catch (_) {}
    }, 50);
  };

  useEffect(() => {
    const onMessage = async (event) => {
      if (event.origin !== CSV_CHECKER_ORIGIN) return;

      const iframeWin = checkerIframeRef.current?.contentWindow;
      if (!iframeWin) return;

      if (event.source !== iframeWin) return;

      const data = event.data;
      if (!data?.type) return;

      if (data.type === "CSV_CHECKER_READY") {
        clearReadyTimeout();

        const file = csvFileRef.current;
        if (!file) return;

        try {
          setIsSendingToChecker(true);
          const buffer = await file.arrayBuffer();

          iframeWin.postMessage(
            {
              type: "CSV_FILE_BUFFER",
              name: file.name,
              mime: "text/csv",
              buffer,
              parentOrigin: window.location.origin,
            },
            CSV_CHECKER_ORIGIN,
            [buffer]
          );
        } catch (e) {
          toast.error("Failed to send file to CSV Checker.");
        } finally {
          setIsSendingToChecker(false);
        }
      }

      if (data.type === "CSV_CHECKER_FINISH" && data.buffer) {
        try {
          const rawName =
            data.name || csvFileRef.current?.name || "contacts.cleaned.csv";

          const safeName = rawName.toLowerCase().endsWith(".csv")
            ? rawName
            : `${rawName}.csv`;

          const cleanedFile = new File([data.buffer], safeName, {
            type: "text/csv",
          });

          setCsvFile(cleanedFile);
          setShowValidationErrors(false);
          setDuplicates([]);
          setInvalidPhoneNumbers([]);

          toast.success("CSV updated from Checker. You can now click Submit.");
          closeCsvChecker();
        } catch (e) {
          toast.error("Failed to receive cleaned CSV from Checker.");
        } finally {
          setIsSendingToChecker(false);
        }
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [clearReadyTimeout, closeCsvChecker]);

  const handleDownloadTemplate = () => {
    const templateData = [
      { mobile: "0711223344", firstName: "John", lastName: "Doe" },
      { mobile: "0722334455", firstName: "Jane", lastName: "Smith" },
    ];
    const csvRows = [
      Object.keys(templateData[0]).join(","),
      ...templateData.map((row) => Object.values(row).join(",")),
    ];
    const blob = new Blob([csvRows.join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    saveAs(blob, "contact_template.csv");
  };

  const validateCsvFile = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onprogress = (evt) => {
        if (!evt.lengthComputable) return;
        const pct = Math.round((evt.loaded / evt.total) * 30);
        setUploadProgress((p) => Math.max(p, Math.min(30, pct)));
        setUploadStage("Reading & validating CSV…");
      };

      reader.onload = (event) => {
        try {
          const text = String(event.target.result || "");
          const lines = text.split(/\r?\n/);

          const normalizeHeader = (h) =>
            h.trim().replace(/^"|"$/g, "").toLowerCase();

          const headers = (lines[0] || "").split(",");
          const mobileIndex = headers.findIndex((h) =>
            ["mobile", "phone", "phonenumber"].includes(normalizeHeader(h))
          );

          if (mobileIndex === -1) {
            reject("CSV file must have a 'mobile' column");
            return;
          }

          const dupSet = new Set();
          const uniqSet = new Set();
          const invalids = [];

          for (let i = 1; i < lines.length; i++) {
            if (!lines[i]?.trim()) continue;

            const cols = lines[i].split(",");
            const phone = (cols[mobileIndex] || "").trim();
            const digits = phone.replace(/\D/g, "");

            if (digits.length < 9) {
              invalids.push({ line: i + 1, phone });
            } else if (uniqSet.has(phone)) {
              dupSet.add(phone);
            } else {
              uniqSet.add(phone);
            }
          }

          setUploadProgress((p) => Math.max(p, 30));

          if (invalids.length || dupSet.size) {
            setInvalidPhoneNumbers(invalids);
            setDuplicates([...dupSet]);
            setShowValidationErrors(true);
            reject({ invalidPhones: invalids, duplicates: [...dupSet] });
          } else {
            resolve(file);
          }
        } catch (e) {
          reject("Error reading the CSV file");
        }
      };

      reader.onerror = () => reject("Error reading the CSV file");
      reader.readAsText(file);
    });

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setErrorMessage("Please select a CSV file");
      setCsvFile(null);
      return;
    }

    const normalized = new File([file], file.name, { type: "text/csv" });

    setCsvFile(normalized);
    setErrorMessage("");
    setShowValidationErrors(false);
    setDuplicates([]);
    setInvalidPhoneNumbers([]);

    setUploadProgress(0);
    setUploadStage("");
    stopSimulatedProgress();
    progressHasRealUpdatesRef.current = false;
  };

  const handleGroupCreate = (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!groupName.trim()) {
      setErrorMessage("Please enter a group name");
      return;
    }
    if (!csvFile) {
      setErrorMessage("Please select a file");
      return;
    }

    setIsSubmitting(true);
    setUploadProgress(0);
    setUploadStage("Starting…");
    stopSimulatedProgress();
    progressHasRealUpdatesRef.current = false;

    validateCsvFile(csvFile)
      .then(() => {
        setUploadStage("Uploading contacts…");
        startSimulatedProgress(30, 95);

        const formValues = {
          org_id,
          name: groupName,
          description,
          contacts: csvFile,
        };
        return contactsUpload(formValues, (pct) => setRealUploadPercent(pct));
      })
      .then((res) => {
        stopSimulatedProgress();
        setUploadStage("Finalizing…");
        setUploadProgress(100);

        if (res?.status === 201) {
          toast.success("CONTACTS UPLOAD SUCCESS");
          setSuccessMessage("Contacts upload successful");
          setErrorMessage("");
          setShowValidationErrors(false);
        } else {
          toast.error("CONTACTS UPLOAD FAILED");
          setErrorMessage("Contacts upload failed. Please try again.");
        }
      })
      .catch((err) => {
        stopSimulatedProgress();

        if (err?.invalidPhones || err?.duplicates) {
          setUploadStage("");
          setUploadProgress(0);
          return;
        }

        if (err?.response?.status === 400) {
          setErrorMessage("Wrong file type selected. Please use CSV format.");
        } else {
          setErrorMessage("Contacts upload failed. Please try again.");
        }

        setUploadStage("");
        setUploadProgress(0);
      })
      .finally(() => {
        setIsSubmitting(false);
        progressHasRealUpdatesRef.current = false;
      });
  };

  const goToCampaign = () => {
    closeModal();

    let target = "";
    switch (service) {
      case "data":
        target = `/apps/data/data-rewards?tab=Campaign`;
        break;
      case "airtime":
        target = `/apps/airtime/airtime-rewards?tab=Campaign`;
        break;
      case "sms":
        target = `/apps/sms/messages`;
        break;
      case "flowbot":
        target = `/apps/flowbot/flowbuilder`;
        break;
      default:
        target = `/apps/${service}?tab=Campaign`;
    }
    router.push(target);
  };

  useEffect(() => {
    const onClick = (e) => {
      if (e.target.id === "authentication-modal" && !isSubmitting) closeModal();
    };
    window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, [closeModal, isSubmitting]);

  return (
    <div
      id="authentication-modal"
      tabIndex={-1}
      aria-hidden="true"
      className="fixed inset-0 z-50 flex items-center justify-center w-full h-screen bg-black/50"
    >
      <div className="relative w-full max-w-2xl p-4 max-h-full">
        <div className="bg-white rounded-lg shadow dark:bg-gray-700 relative">
          {/* Overlay loader and progress bar */}
          {isSubmitting && (
            <div className="absolute inset-0 z-[70] bg-white/80 dark:bg-gray-700/80 flex items-center justify-center p-4">
              <div className="w-full max-w-md bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg px-5 py-4 shadow">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <svg
                      className="h-5 w-5 animate-spin text-orange-500"
                      viewBox="0 0 24 24"
                      fill="none"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                      />
                    </svg>
                    <div className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                      {uploadStage || "Working…"}
                    </div>
                  </div>

                  <div className="text-sm font-bold text-gray-900 dark:text-gray-100 tabular-nums">
                    {Math.min(100, Math.max(0, uploadProgress))}%
                  </div>
                </div>

                <div className="mt-3 h-2 w-full rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-orange-500 transition-[width] duration-300 ease-out"
                    style={{ width: `${Math.min(100, Math.max(0, uploadProgress))}%` }}
                  />
                </div>

                <div className="mt-2 text-xs text-gray-500 dark:text-gray-300">
                  Please don’t close this window while the upload is running.
                </div>
              </div>
            </div>
          )}

          {successMessage ? (
            <div className="p-6 text-center">
              <h2 className="mb-4 text-2xl font-semibold text-green-500">
                Success!
              </h2>
              <p className="mb-6 text-gray-900 dark:text-white">
                {successMessage}
              </p>
              <div className="flex space-x-2">
                <button
                  onClick={() => {
                    setSuccessMessage("");
                    closeModal();
                  }}
                  className="w-full px-5 py-2.5 text-sm font-medium text-white bg-gray-700 rounded-lg hover:bg-gray-800 focus:outline-none focus:ring-4 focus:ring-gray-300"
                >
                  Close
                </button>
                <button
                  onClick={onSuccessAction || goToCampaign}
                  className="w-full px-5 py-2.5 text-sm font-medium text-white bg-orange-400 rounded-lg hover:bg-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-300"
                >
                  {successActionLabel || `Go to ${service.charAt(0).toUpperCase() + service.slice(1)} Campaigns`}
                </button>
              </div>
            </div>
          ) : errorMessage ? (
            <div className="p-6 text-center">
              <h2 className="mb-4 text-2xl font-semibold text-red-500">Oops!</h2>
              <p className="mb-6 text-gray-900 dark:text-white">{errorMessage}</p>
              <button
                onClick={() => setErrorMessage("")}
                className="w-full px-5 py-2.5 text-sm font-medium text-white bg-orange-400 rounded-lg hover:bg-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-300"
              >
                OK
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between p-4 border-b dark:border-gray-600">
                <h3 className="text-xl font-semibold text-gray-900 dark:text-white">
                  New Group
                </h3>

                <button
                  onClick={handleDownloadTemplate}
                  type="button"
                  className="px-4 py-1 text-sm font-medium text-orange-400 border border-orange-400 rounded-lg hover:bg-orange-50 focus:outline-none focus:ring-2 focus:ring-orange-300"
                >
                  Download CSV Template
                </button>
              </div>

              <div className="p-6">
                <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
                  <div>
                    <label
                      htmlFor="groupName"
                      className="block mb-2 text-sm font-medium text-gray-900 dark:text-white"
                    >
                      Group Name
                    </label>
                    <input
                      type="text"
                      id="groupName"
                      className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                      placeholder="Group 1"
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      required
                      disabled={isSubmitting}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="csvFile"
                      className="block mb-2 text-sm font-medium text-gray-900 dark:text-white"
                    >
                      Upload CSV File
                    </label>

                    <input
                      type="file"
                      id="csvFile"
                      accept=".csv"
                      className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                      onChange={handleFileChange}
                      required
                      disabled={isSubmitting}
                    />

                    <div className="mt-2 flex items-center justify-between">
                      <p className="text-xs text-gray-500">
                        You can validate & clean your CSV before uploading.
                      </p>

                      <button
                        type="button"
                        onClick={handleProceedToCsvChecker}
                        disabled={!csvFile || isSubmitting}
                        className={`inline-flex items-center gap-2 text-sm font-medium
                          ${
                            csvFile && !isSubmitting
                              ? "text-orange-500 hover:text-orange-600"
                              : "text-gray-300 cursor-not-allowed"
                          }
                        `}
                      >
                        <span className="underline underline-offset-4">
                          Proceed to CSV Checker
                        </span>

                        <span className="inline-flex items-center rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-orange-600">
                          BETA
                        </span>

                        <svg
                          className="h-4 w-4"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <path d="M11 3a1 1 0 100 2h2.586l-6.293 6.293a1 1 0 101.414 1.414L15 6.414V9a1 1 0 102 0V4a1 1 0 00-1-1h-5z" />
                          <path d="M5 5a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2v-3a1 1 0 10-2 0v3H5V7h3a1 1 0 100-2H5z" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  {showValidationErrors && (
                    <div className="p-4 mt-2 bg-red-50 border border-red-200 rounded-lg">
                      <h4 className="mb-2 text-sm font-medium text-red-600">
                        Please fix these before uploading:
                      </h4>

                      {invalidPhoneNumbers.length > 0 && (
                        <div className="mb-2 text-xs text-red-500">
                          <p>Invalid phone numbers (less than 9 digits):</p>
                          <ul className="list-disc list-inside ml-4">
                            {invalidPhoneNumbers.slice(0, 5).map((item, i) => (
                              <li key={i}>
                                Line {item.line}: {item.phone}
                              </li>
                            ))}
                            {invalidPhoneNumbers.length > 5 && (
                              <li>
                                ...and {invalidPhoneNumbers.length - 5} more
                              </li>
                            )}
                          </ul>
                        </div>
                      )}

                      {duplicates.length > 0 && (
                        <div className="text-xs text-red-500">
                          <p>Duplicate phone numbers:</p>
                          <ul className="list-disc list-inside ml-4">
                            {duplicates.slice(0, 5).map((phone, i) => (
                              <li key={i}>{phone}</li>
                            ))}
                            {duplicates.length > 5 && (
                              <li>...and {duplicates.length - 5} more</li>
                            )}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="description"
                      className="block mb-2 text-sm font-medium text-gray-900 dark:text-white"
                    >
                      Description
                    </label>
                    <textarea
                      id="description"
                      rows="4"
                      className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                      placeholder="Description for the group"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      required
                      disabled={isSubmitting}
                    />
                  </div>

                  <div className="flex space-x-2">
                    <button
                      type="button"
                      onClick={closeModal}
                      disabled={isSubmitting}
                      className={`w-full px-5 py-2.5 text-sm font-medium text-white bg-gray-700 rounded-lg hover:bg-gray-800 focus:outline-none focus:ring-4 focus:ring-gray-300 ${
                        isSubmitting ? "opacity-60 cursor-not-allowed" : ""
                      }`}
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      onClick={handleGroupCreate}
                      disabled={isSubmitting}
                      className={`w-full px-5 py-2.5 text-sm font-medium text-white bg-orange-400 rounded-lg hover:bg-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-300 flex items-center justify-center gap-2 ${
                        isSubmitting ? "opacity-80 cursor-not-allowed" : ""
                      }`}
                    >
                      {isSubmitting ? "Uploading..." : "Submit"}
                    </button>
                  </div>
                </form>

                <ToastContainer position="top-right" autoClose={3000} />
              </div>

              {isCsvCheckerOpen && (
                <div
                  id="csv-checker-modal-overlay"
                  className="fixed inset-0 z-[60] flex items-center justify-center w-full h-screen bg-black/50 p-4"
                  onClick={(e) => {
                    if (e.target.id === "csv-checker-modal-overlay")
                      closeCsvChecker();
                  }}
                >
                  <div className="relative w-full max-w-5xl max-h-full">
                    <div className="bg-white rounded-lg shadow dark:bg-gray-700 overflow-hidden relative">
                      <div className="flex items-center justify-between p-4 border-b dark:border-gray-600">
                        <div className="flex items-center gap-2">
                          <h3 className="text-xl font-semibold text-gray-900 dark:text-white">
                            CSV Checker
                          </h3>
                          <span className="inline-flex items-center rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-orange-600">
                            BETA
                          </span>

                          {isSendingToChecker && (
                            <span className="ml-3 inline-flex items-center gap-2 text-xs font-medium text-gray-600 dark:text-gray-200">
                              <svg
                                className="h-4 w-4 animate-spin text-orange-500"
                                viewBox="0 0 24 24"
                                fill="none"
                              >
                                <circle
                                  className="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  strokeWidth="4"
                                />
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                                />
                              </svg>
                              Sending file to checker…
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={closeCsvChecker}
                          className="px-4 py-1 text-sm font-medium text-orange-400 border border-orange-400 rounded-lg hover:bg-orange-50 focus:outline-none focus:ring-2 focus:ring-orange-300"
                        >
                          Close
                        </button>
                      </div>

                      <div className="h-[75vh]">
                        <iframe
                          ref={checkerIframeRef}
                          src={CSV_CHECKER_URL}
                          className="h-full w-full"
                          title="CSV Checker"
                          onLoad={() => {
                            try {
                              checkerIframeRef.current?.contentWindow?.postMessage(
                                {
                                  type: "CSV_PARENT_INIT",
                                  parentOrigin: window.location.origin,
                                },
                                CSV_CHECKER_ORIGIN
                              );
                            } catch (_) {}
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default NewGroupModal;

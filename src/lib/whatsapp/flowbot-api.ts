export const FLOWBOT_BASE_URL = "https://flowbot-1048592730476.europe-west4.run.app/api/v2";

export const flowbotHeaders = {
  "Content-Type": "application/json",
  "user_id": "admin",
};

export function requestFlowbot(path: string, init?: Omit<RequestInit, "headers">) {
  return fetch(`${FLOWBOT_BASE_URL}${path}`, { ...init, headers: flowbotHeaders });
}

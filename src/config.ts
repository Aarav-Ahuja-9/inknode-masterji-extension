export const INKNODE_APP_URL = "https://write-inknode.vercel.app";
export const INKNODE_SIGN_IN_URL = `${INKNODE_APP_URL}/auth/signin`;
export const INKNODE_CUSTOM_DOMAIN = "https://inknode.online";

export const DEFAULT_BRIDGE_URL = (
  (import.meta.env.VITE_BRIDGE_SERVER_URL as string | undefined) ||
  "https://inknode-masterji-server.vercel.app"
)
  .trim()
  .replace(/\/+$/, "");

const STORAGE_KEY_BACKEND = "inknode_bridge_server_url";

export async function getBackendUrl(): Promise<string> {
  return new Promise((resolve) => {
    chrome.storage.local.get([STORAGE_KEY_BACKEND], (result) => {
      const value = result[STORAGE_KEY_BACKEND];
      if (typeof value === "string" && value.trim().length > 0) {
        resolve(value.trim().replace(/\/+$/, ""));
      } else {
        resolve(DEFAULT_BRIDGE_URL);
      }
    });
  });
}

export async function setBackendUrl(url: string): Promise<string> {
  const normalized = url.trim().replace(/\/+$/, "");
  return new Promise((resolve) => {
    if (!normalized) {
      chrome.storage.local.remove([STORAGE_KEY_BACKEND], () => resolve(DEFAULT_BRIDGE_URL));
      return;
    }
    chrome.storage.local.set({ [STORAGE_KEY_BACKEND]: normalized }, () => {
      resolve(normalized);
    });
  });
}

import { DEFAULT_SETTINGS, type ExtensionSettings } from "./types";

const URL_PATTERN = /^https:\/\/raw\.githubusercontent\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/.+\.json$/;

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing options element: ${id}`);
  return node as T;
}

const urlInput = byId<HTMLInputElement>("dataset-url");
const enabledInput = byId<HTMLInputElement>("refresh-enabled");
const saveButton = byId<HTMLButtonElement>("save-settings");
const refreshButton = byId<HTMLButtonElement>("refresh-now");
const status = byId<HTMLParagraphElement>("status");
let currentSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };

function showStatus(message: string, error = false): void {
  status.textContent = message;
  status.dataset.state = error ? "error" : "success";
}

function send<T>(message: unknown): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}

async function load(): Promise<void> {
  try {
    const response = await send<{ ok: boolean; settings?: ExtensionSettings } | undefined>({ type: "LEETINTEL_GET_SETTINGS" });
    const settings = response?.settings ?? DEFAULT_SETTINGS;
    currentSettings = { ...DEFAULT_SETTINGS, ...settings };
    urlInput.value = settings.url;
    enabledInput.checked = settings.enabled;
    showStatus("Settings loaded.");
  } catch {
    showStatus("Unable to load settings. Reload this options page.", true);
  }
}

saveButton.addEventListener("click", async () => {
  const url = urlInput.value.trim();
  const enabled = enabledInput.checked;
  if (url && !URL_PATTERN.test(url)) {
    showStatus("Enter a direct HTTPS raw.githubusercontent.com JSON URL.", true);
    return;
  }
  if (enabled && !url) {
    showStatus("Add a dataset URL before enabling automatic refresh.", true);
    return;
  }
  saveButton.disabled = true;
  try {
    if (enabled) {
      const granted = await chrome.permissions.request({ origins: ["https://raw.githubusercontent.com/*"] });
      if (!granted) {
        showStatus("Host permission was not granted. Refresh remains disabled.", true);
        return;
      }
    }
    const response = await send<{ ok: boolean; message?: string }>({
      type: "LEETINTEL_SAVE_SETTINGS",
      settings: { ...currentSettings, enabled, url }
    });
    if (!response?.ok) throw new Error(response?.message ?? "Save failed.");
    currentSettings = { ...currentSettings, enabled, url };
    showStatus("Settings saved.");
  } catch (error) {
    showStatus(error instanceof Error ? error.message : "Could not save settings.", true);
  } finally {
    saveButton.disabled = false;
  }
});

refreshButton.addEventListener("click", async () => {
  refreshButton.disabled = true;
  showStatus("Refreshing dataset…");
  try {
    const response = await send<{ ok: boolean; message?: string }>({ type: "LEETINTEL_REFRESH_NOW" });
    showStatus(response?.message ?? "Refresh failed.", !response?.ok);
  } catch {
    showStatus("Refresh request failed.", true);
  } finally {
    refreshButton.disabled = false;
  }
});

void load();

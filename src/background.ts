import { DEFAULT_SETTINGS, type ExtensionSettings } from "./types";
import { validateDataset } from "./data/schema";

const SETTINGS_KEY = "leetintel.settings.v1";
const DATASET_CACHE_KEY = "leetintel.dataset.v1";
const DATASET_CACHE_VERSION_KEY = "leetintel.dataset.cacheVersion";
const REFRESH_ALARM = "leetintel.dataset.refresh";
const MAX_DATASET_BYTES = 5 * 1024 * 1024;

function isAllowedDatasetUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 2_048) return false;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" &&
      url.hostname === "raw.githubusercontent.com" &&
      !url.username && !url.password &&
      !url.search && !url.hash &&
      url.pathname.split("/").filter(Boolean).length >= 4 &&
      url.pathname.toLowerCase().endsWith(".json");
  } catch {
    return false;
  }
}

function normalizeSettings(input: unknown): ExtensionSettings {
  const value = input && typeof input === "object" ? input as Record<string, unknown> : {};
  return {
    collapsed: typeof value.collapsed === "boolean" ? value.collapsed : DEFAULT_SETTINGS.collapsed,
    sort: ["frequency", "alphabetical", "recency"].includes(String(value.sort)) ? value.sort as ExtensionSettings["sort"] : DEFAULT_SETTINGS.sort,
    theme: ["auto", "light", "dark"].includes(String(value.theme)) ? value.theme as ExtensionSettings["theme"] : DEFAULT_SETTINGS.theme,
    selectedWindow: ["30d", "3m", "6m", "1y", "all"].includes(String(value.selectedWindow)) ? value.selectedWindow as ExtensionSettings["selectedWindow"] : DEFAULT_SETTINGS.selectedWindow,
    enabled: value.enabled === true,
    url: isAllowedDatasetUrl(value.url) ? value.url : ""
  };
}

async function readSettings(): Promise<ExtensionSettings> {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  return normalizeSettings(stored[SETTINGS_KEY]);
}

async function writeSettings(input: unknown): Promise<ExtensionSettings> {
  const settings = normalizeSettings(input);
  await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
  await configureRefreshAlarm(settings);
  return settings;
}

async function configureRefreshAlarm(settings: ExtensionSettings): Promise<void> {
  await chrome.alarms.clear(REFRESH_ALARM);
  if (settings.enabled && settings.url) {
    chrome.alarms.create(REFRESH_ALARM, { periodInMinutes: 24 * 60, delayInMinutes: 1 });
  }
}

async function readResponseWithLimit(response: Response, maxBytes: number): Promise<Uint8Array> {
  if (!response.body) throw new Error("Dataset response has no readable body.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error("Dataset exceeds the 5 MB limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

async function refreshDataset(): Promise<{ ok: boolean; message: string }> {
  const settings = await readSettings();
  if (!settings.enabled || !isAllowedDatasetUrl(settings.url)) {
    return { ok: false, message: "Automatic refresh is disabled or the dataset URL is invalid." };
  }
  const hasPermission = await chrome.permissions.contains({ origins: ["https://raw.githubusercontent.com/*"] });
  if (!hasPermission) return { ok: false, message: "Grant raw.githubusercontent.com permission in extension settings first." };
  try {
    const response = await fetch(settings.url, {
      method: "GET",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      headers: { Accept: "application/json" }
    });
    if (!response.ok) return { ok: false, message: `Dataset host returned HTTP ${response.status}.` };
    const declaredSize = Number(response.headers.get("content-length") ?? 0);
    if (declaredSize > MAX_DATASET_BYTES) return { ok: false, message: "Dataset exceeds the 5 MB limit." };
    const body = await readResponseWithLimit(response, MAX_DATASET_BYTES);
    const text = new TextDecoder("utf-8", { fatal: true }).decode(body);
    const dataset = validateDataset(JSON.parse(text) as unknown);
    await chrome.storage.local.set({
      [DATASET_CACHE_KEY]: dataset,
      [DATASET_CACHE_VERSION_KEY]: 1,
      "leetintel.dataset.updatedAt": new Date().toISOString()
    });
    return { ok: true, message: `Dataset updated (${Object.keys(dataset.problems).length.toLocaleString()} problems).` };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown error";
    return { ok: false, message: `Refresh failed: ${detail}` };
  }
}

async function restoreScheduledRefresh(): Promise<void> {
  const existing = await chrome.storage.local.get(SETTINGS_KEY);
  if (!existing[SETTINGS_KEY]) await chrome.storage.local.set({ [SETTINGS_KEY]: DEFAULT_SETTINGS });
  await configureRefreshAlarm(normalizeSettings(existing[SETTINGS_KEY] ?? DEFAULT_SETTINGS));
}

chrome.runtime.onInstalled.addListener(() => { void restoreScheduledRefresh(); });
chrome.runtime.onStartup.addListener(() => { void restoreScheduledRefresh(); });

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === REFRESH_ALARM) void refreshDataset();
});

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  if (!message || typeof message !== "object") return false;
  const request = message as { type?: string; settings?: unknown };
  if (request.type === "LEETINTEL_GET_SETTINGS") {
    void readSettings().then((settings) => sendResponse({ ok: true, settings })).catch(() => sendResponse({ ok: false }));
    return true;
  }
  if (request.type === "LEETINTEL_SAVE_SETTINGS") {
    void writeSettings(request.settings).then((settings) => sendResponse({ ok: true, settings })).catch(() => sendResponse({ ok: false, message: "Could not save settings." }));
    return true;
  }
  if (request.type === "LEETINTEL_REFRESH_NOW") {
    void refreshDataset().then(sendResponse).catch(() => sendResponse({ ok: false, message: "Refresh failed." }));
    return true;
  }
  if (request.type === "LEETINTEL_GET_DATASET_STATUS") {
    void chrome.storage.local.get([DATASET_CACHE_KEY, "leetintel.dataset.updatedAt"])
      .then((stored) => sendResponse({
        ok: true,
        cached: Boolean(stored[DATASET_CACHE_KEY]),
        updatedAt: stored["leetintel.dataset.updatedAt"] ?? null
      }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  return false;
});

chrome.action.onClicked.addListener(() => { void chrome.runtime.openOptionsPage(); });

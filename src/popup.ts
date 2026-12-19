import type { ProblemAnalysis, RecencyWindow, SortMode } from "./types";

interface PopupSnapshot { ok: boolean; title: string; slug: string; difficulty: string; url: string; analysis?: ProblemAnalysis; }
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let snapshot: PopupSnapshot | null = null;
let windowKey: RecencyWindow = "3m";
let sortMode: SortMode = "frequency";
const windows: Array<{ key: RecencyWindow; label: string }> = [
  { key: "30d", label: "30D" }, { key: "3m", label: "3M" }, { key: "6m", label: "6M" }, { key: "1y", label: "1Y" }, { key: "all", label: "ALL" }
];
const colors: Record<string, string> = {
  google: "#4285F4", amazon: "#26384A", microsoft: "#2775D2", meta: "#0866FF", apple: "#59616D", netflix: "#E50914",
  adobe: "#E32929", uber: "#202020", walmart: "#1677D2", bloomberg: "#242424", tiktok: "#15151B", oracle: "#C74634",
  samsung: "#1428A0", nvidia: "#76B900", paypal: "#1265A8", salesforce: "#159BD7", linkedin: "#0A66C2", twitter: "#1D9BF0",
  bytedance: "#25252B", intuit: "#236CFF", spotify: "#1DB954", yahoo: "#6001D2", goldman: "#5A9BD5", flipkart: "#2874F0", atlassian: "#1868DB"
};
function companyColor(name: string): string { const key = name.toLowerCase(); return Object.entries(colors).find(([brand]) => key.includes(brand))?.[1] ?? "#526987"; }
function initials(name: string): string { const words = name.trim().split(/\s+/); return (words.length > 1 ? words.slice(0, 2).map((part) => part[0]).join("") : name.slice(0, 2)).toUpperCase(); }
function render(): void {
  if (!snapshot?.analysis) return;
  const analysis = snapshot.analysis;
  $("page-state").hidden = true;
  $("insights").hidden = false;
  $("problem-title").textContent = snapshot.title || snapshot.slug;
  $("difficulty").textContent = snapshot.difficulty;
  $("slug").textContent = snapshot.slug;
  $("score").innerHTML = `${Math.round(analysis.likelihood * 100)}<small>/100</small>`;
  $("score-fill").style.width = `${Math.round(analysis.likelihood * 100)}%`;
  $("score-caption").textContent = analysis.isFallback ? "Topic overlap estimate" : "Company frequency heuristic";
  $("priority").textContent = `${analysis.priority.toUpperCase()} PRIORITY`;
  $("freshness").textContent = analysis.isStale ? "Source data may be stale" : "Source snapshot available";
  $("open-problem").onclick = () => { if (snapshot?.url) void chrome.tabs.create({ url: snapshot.url }); };
  const tabs = $("windows"); tabs.replaceChildren();
  for (const item of windows) {
    const button = document.createElement("button"); button.type = "button"; button.textContent = item.label;
    button.setAttribute("aria-pressed", String(windowKey === item.key));
    button.addEventListener("click", () => { windowKey = item.key; render(); }); tabs.append(button);
  }
  const list = $("company-list"); list.replaceChildren();
  const companies = [...analysis.companies].filter((company) => typeof company.frequencies[windowKey] === "number");
  companies.sort((a, b) => sortMode === "alphabetical" ? a.name.localeCompare(b.name) : (b.frequencies[windowKey] ?? -1) - (a.frequencies[windowKey] ?? -1));
  $("company-count").textContent = `${companies.length} ${companies.length === 1 ? "company" : "companies"}`;
  if (!companies.length) {
    const empty = document.createElement("div"); empty.className = "empty-list";
    empty.textContent = analysis.isFallback ? "No direct company records. Topic-based similar-company signals are shown below." : "No company frequency is available for this time window.";
    list.append(empty);
  }
  for (const company of companies) {
    const value = company.frequencies[windowKey] ?? 0;
    const percent = Math.round(value * 100);
    const row = document.createElement("div"); row.className = "company-row";
    const logo = document.createElement("div"); logo.className = "company-logo"; logo.textContent = initials(company.name); logo.style.background = companyColor(company.name); logo.setAttribute("aria-label", `${company.name} monogram`);
    const copy = document.createElement("div"); copy.className = "company-copy";
    const name = document.createElement("div"); name.className = "company-name"; name.textContent = company.name;
    const bar = document.createElement("div"); bar.className = "company-bar"; const fill = document.createElement("span"); fill.style.width = `${percent}%`; bar.append(fill); copy.append(name, bar);
    const percentNode = document.createElement("div"); percentNode.className = "company-percent"; percentNode.textContent = `${percent}%`;
    row.append(logo, copy, percentNode); list.append(row);
  }
  const fallback = $("fallback-note"); fallback.hidden = !analysis.isFallback;
  fallback.textContent = analysis.similarCompanies.length ? `Similar problems asked by: ${analysis.similarCompanies.map((item) => `${item.name} (${Math.round(item.score * 100)}%)`).join(" · ")}` : "No similar company signals are available in the local dataset.";
}
async function init(): Promise<void> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab?.id || !tab.url || !/^https?:\/\/(www\.)?leetcode\.com\/problems\//i.test(tab.url) && !/^https?:\/\/leetcode\.cn\/problems\//i.test(tab.url)) return;
  try {
    snapshot = await chrome.tabs.sendMessage(tab.id, { type: "LEETINTEL_GET_ACTIVE_PROBLEM" }) as PopupSnapshot;
    if (snapshot?.ok && snapshot.analysis) render();
    else if (snapshot?.ok) showProblemWithoutData(snapshot);
  } catch { /* Content script may not have initialized yet; show the neutral empty state. */ }
}
function showProblemWithoutData(value: PopupSnapshot): void {
  $("page-state").querySelector("h1")!.textContent = value.title || "Problem detected";
  $("page-state").querySelector("p")!.textContent = "Company data is unavailable for this problem yet. Try refreshing the LeetCode page.";
}
function openSettings(): void { void chrome.runtime.openOptionsPage(); }
$("settings").addEventListener("click", openSettings);
$("footer-settings").addEventListener("click", openSettings);
$("open-leetcode").addEventListener("click", () => { void chrome.tabs.create({ url: "https://leetcode.com/problemset/" }); });
$("sort").addEventListener("change", (event) => { sortMode = (event.currentTarget as HTMLSelectElement).value as SortMode; render(); });
void init();

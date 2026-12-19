import type { CompanyRecord, ProblemAnalysis, RecencyWindow, SortMode, ThemeMode, UserPreferences } from "../types";
import { sortCompanies } from "../data/loader";

export interface PanelHandle {
  update(analysis: ProblemAnalysis, preferences: UserPreferences): void;
  isMounted(): boolean;
  remove(): void;
}

const WINDOWS: Array<{ key: RecencyWindow; label: string }> = [
  { key: "30d", label: "30 days" },
  { key: "3m", label: "3 months" },
  { key: "6m", label: "6 months" },
  { key: "1y", label: "1 year" },
  { key: "all", label: "All-time" }
];

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function setTheme(root: HTMLElement, theme: ThemeMode): void {
  const documentStyle = getComputedStyle(document.documentElement);
  const bodyStyle = document.body ? getComputedStyle(document.body) : null;
  const themeHints = `${document.documentElement.dataset.theme ?? ""} ${document.documentElement.className} ${document.body?.className ?? ""}`.toLowerCase();
  const backgroundLuminance = (color: string): number | null => {
    const channels = color.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    if (channels.length < 3 || (channels.length >= 4 && channels[3] === 0)) return null;
    return channels[0] * 0.299 + channels[1] * 0.587 + channels[2] * 0.114;
  };
  const luminance = backgroundLuminance(bodyStyle?.backgroundColor ?? "") ?? backgroundLuminance(documentStyle.backgroundColor);
  const backgroundIsDark = luminance !== null && luminance < 128;
  const prefersDark = documentStyle.colorScheme === "dark" || /(^|\b)(dark|night)(\b|$)/.test(themeHints) || backgroundIsDark || matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = theme === "auto" ? (prefersDark ? "dark" : "light") : theme;
}

function companyRow(company: CompanyRecord, window: RecencyWindow): HTMLElement {
  const row = element("div", "leetintel-company-row");
  const info = element("div", "leetintel-company-info");
  const badge = element("span", "leetintel-company-mark", company.name.slice(0, 1).toUpperCase());
  badge.setAttribute("aria-hidden", "true");
  const name = element("span", "leetintel-company-name", company.name);
  info.append(badge, name);
  const value = company.frequencies[window];
  const valid = typeof value === "number" && Number.isFinite(value);
  const percent = valid ? Math.round((value as number) * 100) : null;
  const progress = element("div", "leetintel-company-progress");
  const track = element("span", "leetintel-progress-track");
  const fill = element("span", "leetintel-progress-fill");
  fill.style.width = `${percent ?? 0}%`;
  track.append(fill);
  progress.append(track);
  const valueText = element("span", "leetintel-company-percent", percent === null ? "—" : `${percent}%`);
  row.append(info, progress, valueText);
  return row;
}

export function mountPanel(host: Element, onPreferences: (preferences: Partial<UserPreferences>) => void): PanelHandle {
  const root = element("section", "leetintel-panel");
  root.setAttribute("aria-label", "LeetLAB company frequency insights");
  root.setAttribute("aria-busy", "true");
  const loading = element("div", "leetintel-loading");
  loading.append(element("span", "leetintel-skeleton leetintel-skeleton-title"));
  loading.append(element("span", "leetintel-skeleton leetintel-skeleton-score"));
  loading.append(element("span", "leetintel-skeleton leetintel-skeleton-line"));
  root.append(loading);
  setTheme(root, "auto");
  host.parentElement?.insertBefore(root, host.nextSibling);
  if (!root.isConnected) host.append(root);
  let analysis: ProblemAnalysis | null = null;
  let preferences: UserPreferences | null = null;
  let query = "";

  const render = () => {
    if (!analysis || !preferences) return;
    root.replaceChildren();
    root.setAttribute("aria-busy", "false");
    setTheme(root, preferences.theme);

    const header = element("div", "leetintel-header");
    const headingWrap = element("div", "leetintel-heading-wrap");
    const eyebrow = element("span", "leetintel-eyebrow", "LEETLAB · LEETCODE INTELLIGENCE");
    const heading = element("h2", "leetintel-heading", "Interview likelihood");
    headingWrap.append(eyebrow, heading);
    const headerActions = element("div", "leetintel-header-actions");
    if (analysis.isStale) {
      const stale = element("span", "leetintel-stale", "Data may be stale");
      stale.title = "At least one source snapshot is older than 90 days or has no known snapshot date.";
      headerActions.append(stale);
    }
    const theme = element("button", "leetintel-collapse", `Theme: ${preferences.theme}`);
    theme.type = "button";
    theme.setAttribute("aria-label", "Change panel theme");
    theme.addEventListener("click", () => {
      const nextTheme: ThemeMode = preferences?.theme === "auto" ? "dark" : preferences?.theme === "dark" ? "light" : "auto";
      onPreferences({ theme: nextTheme });
    });
    headerActions.append(theme);
    const collapse = element("button", "leetintel-collapse", preferences.collapsed ? "Expand" : "Collapse");
    collapse.type = "button";
    collapse.setAttribute("aria-expanded", String(!preferences.collapsed));
    collapse.addEventListener("click", () => onPreferences({ collapsed: !preferences?.collapsed }));
    headerActions.append(collapse);
    header.append(headingWrap, headerActions);
    root.append(header);
    if (preferences.collapsed) return;

    const scoreBlock = element("div", "leetintel-score-block");
    const scoreNumber = element("strong", "leetintel-score-number", `${Math.round(analysis.likelihood * 100)}%`);
    const scoreMeta = element("div", "leetintel-score-meta");
    const scoreText = element("span", "leetintel-score-caption", analysis.isFallback ? "Topic-based estimate" : "Heuristic signal from company data");
    const priority = element("span", `leetintel-priority leetintel-priority-${analysis.priority.toLowerCase()}`, `${analysis.priority} priority`);
    scoreMeta.append(scoreText, priority);
    const gauge = element("div", "leetintel-gauge");
    const gaugeFill = element("span", "leetintel-gauge-fill");
    gaugeFill.style.width = `${Math.round(analysis.likelihood * 100)}%`;
    gauge.append(gaugeFill);
    scoreBlock.append(scoreNumber, scoreMeta, gauge);
    root.append(scoreBlock);

    const disclaimer = element("p", "leetintel-disclaimer", "This is a prioritization heuristic, not a statistically calibrated chance of an interview question.");
    root.append(disclaimer);

    if (analysis.isFallback) {
      const fallback = element("div", "leetintel-fallback");
      fallback.append(element("p", "leetintel-fallback-title", "No company data yet — showing topic-based estimate"));
      fallback.append(element("p", "leetintel-fallback-subtitle", analysis.similarProblemCount
        ? `Based on ${analysis.similarProblemCount} local problems with overlapping topic tags.`
        : "No matching topic-tag data is available in the bundled dataset."));
      if (analysis.similarCompanies.length) {
        const similar = element("div", "leetintel-similar-list");
        similar.append(element("span", "leetintel-similar-label", "Similar problems asked by"));
        for (const company of analysis.similarCompanies.slice(0, 6)) {
          const chip = element("span", "leetintel-company-chip", `${company.name} · ${Math.round(company.score * 100)}%`);
          chip.title = `Seen on ${company.matchedProblems} matching local problem record(s)`;
          similar.append(chip);
        }
        fallback.append(similar);
      }
      root.append(fallback);
      return;
    }

    const controls = element("div", "leetintel-controls");
    const tabs = element("div", "leetintel-tabs");
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Company frequency time window");
    for (const item of WINDOWS) {
      const tab = element("button", `leetintel-tab${preferences.selectedWindow === item.key ? " is-active" : ""}`, item.label);
      tab.type = "button";
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(preferences.selectedWindow === item.key));
      tab.addEventListener("click", () => onPreferences({ selectedWindow: item.key }));
      tabs.append(tab);
    }
    controls.append(tabs);
    const toolbar = element("div", "leetintel-toolbar");
    const list = element("div", "leetintel-company-list");
    list.setAttribute("aria-live", "polite");
    const search = element("input", "leetintel-search") as HTMLInputElement;
    search.type = "search";
    search.placeholder = "Filter companies";
    search.setAttribute("aria-label", "Filter companies");
    search.value = query;
    let searchFrame = 0;
    search.addEventListener("input", () => {
      query = search.value;
      if (searchFrame) cancelAnimationFrame(searchFrame);
      searchFrame = requestAnimationFrame(() => {
        renderCompanyList(list, analysis?.companies ?? [], preferences?.selectedWindow ?? "3m", preferences?.sort ?? "frequency");
        searchFrame = 0;
      });
    });
    const sort = element("select", "leetintel-sort") as HTMLSelectElement;
    sort.setAttribute("aria-label", "Sort companies");
    const sortOptions: Array<{ value: SortMode; label: string }> = [
      { value: "frequency", label: "Most frequent" },
      { value: "alphabetical", label: "A to Z" },
      { value: "recency", label: "Most recent" }
    ];
    for (const option of sortOptions) {
      const node = element("option", undefined, option.label);
      node.value = option.value;
      sort.append(node);
    }
    sort.value = preferences.sort;
    sort.addEventListener("change", () => onPreferences({ sort: sort.value as SortMode }));
    toolbar.append(search, sort);
    controls.append(toolbar);
    root.append(controls);

    renderCompanyList(list, analysis.companies, preferences.selectedWindow, preferences.sort);
    root.append(list);
    if (!analysis.companies.some((company) => typeof company.frequencies[preferences?.selectedWindow ?? "3m"] === "number")) {
      root.append(element("p", "leetintel-empty-note", "No frequency values are available for this time window. Try another window."));
    }
  };

  function renderCompanyList(list: HTMLElement, companies: CompanyRecord[], window: RecencyWindow, sort: SortMode): void {
    const filtered = sortCompanies(companies, sort, window).filter((company) => company.name.toLowerCase().includes(query.trim().toLowerCase()));
    list.replaceChildren();
    if (!filtered.length) {
      list.append(element("p", "leetintel-empty-note", query ? "No matching companies." : "No company records for this problem."));
      return;
    }
    for (const company of filtered) list.append(companyRow(company, window));
  }

  return {
    update(nextAnalysis, nextPreferences) {
      analysis = nextAnalysis;
      preferences = nextPreferences;
      render();
    },
    isMounted() { return root.isConnected; },
    remove() { root.remove(); }
  };
}

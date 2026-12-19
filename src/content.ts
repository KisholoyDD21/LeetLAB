import type { Dataset, Difficulty, ProblemAnalysis, UserPreferences } from "./types";
import { DEFAULT_PREFERENCES } from "./types";
import { analyzeProblem, loadDataset, loadSettings } from "./data/loader";
import { validateDataset } from "./data/schema";
import { mountPanel, type PanelHandle } from "./ui/panel";

let activeSlug = "";
let activeHost: Element | null = null;
let panel: PanelHandle | null = null;
let datasetPromise: ReturnType<typeof loadDataset> | null = null;
let dataset: Dataset | null = null;
let dataReady = false;
let preferences: UserPreferences = { ...DEFAULT_PREFERENCES };
let observer: MutationObserver | null = null;
let scheduled = false;
let latestAnalysis: ProblemAnalysis | null = null;
let latestTitle = "";
let latestDifficulty: Difficulty = "Unknown";

void loadSettings().then((settings) => {
  preferences = {
    collapsed: settings.collapsed,
    sort: settings.sort,
    theme: settings.theme,
    selectedWindow: settings.selectedWindow
  };
  scheduleScan();
});

function getProblemSlug(): string {
  const match = location.pathname.match(/^\/problems\/([^/?#]+)/i);
  if (!match) return "";
  return match[1].toLowerCase().replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

function findTitle(): Element | null {
  const preferred = document.querySelector('[data-cy="question-title"]');
  if (preferred) return preferred;
  const heading = document.querySelector("main h1, [role='main'] h1, h1");
  if (heading) return heading;
  return document.querySelector("[data-cy='question-title'] h1");
}

function findDifficulty(title: Element): Difficulty {
  const scope = title.closest("main") ?? title.parentElement?.parentElement ?? document.body;
  const candidates = scope.querySelectorAll("[diff], [class*='difficulty'], [data-difficulty]");
  for (const node of Array.from(candidates).slice(0, 20)) {
    const text = `${node.textContent ?? ""} ${node.getAttribute("diff") ?? ""} ${node.getAttribute("data-difficulty") ?? ""}`.toLowerCase();
    if (/\bhard\b/.test(text)) return "Hard";
    if (/\bmedium\b/.test(text)) return "Medium";
    if (/\beasy\b/.test(text)) return "Easy";
  }
  return "Unknown";
}

function readTopicTags(title: Element): string[] {
  const scope = title.closest("main") ?? document.querySelector("main") ?? document.body;
  const tags = new Set<string>();
  for (const anchor of Array.from(scope.querySelectorAll('a[href*="/tag/"]'))) {
    const value = anchor.textContent?.trim();
    if (value && value.length <= 80) tags.add(value);
    if (tags.size >= 30) break;
  }
  return [...tags];
}

function persistPreferences(update: Partial<UserPreferences>): void {
  preferences = { ...preferences, ...update };
  void chrome.storage.local.get("leetintel.settings.v1").then((stored) => {
    const existing = stored["leetintel.settings.v1"];
    const current = existing && typeof existing === "object" ? existing as Record<string, unknown> : {};
    return chrome.storage.local.set({ "leetintel.settings.v1": { ...current, ...preferences } });
  }).catch(() => {
    // Preferences are optional; a storage error must not interfere with LeetCode.
  });
  scheduleScan();
}

function renderForCurrentProblem(): void {
  const slug = getProblemSlug();
  if (!slug) {
    panel?.remove();
    panel = null;
    latestAnalysis = null;
    latestTitle = "";
    activeSlug = "";
    activeHost = null;
    return;
  }
  const title = findTitle();
  if (!title || !title.isConnected) return;
  const titleContainer = title.closest('[data-cy="question-title"]') ?? title.parentElement;
  const host = titleContainer?.parentElement ?? titleContainer;
  if (!host) return;

  if (slug !== activeSlug || host !== activeHost || !panel?.isMounted()) {
    panel?.remove();
    panel = null;
    activeSlug = slug;
    activeHost = host;
    panel = mountPanel(host, persistPreferences);
  }
  if (!dataset) {
    if (dataReady) {
      panel?.remove();
      panel = null;
    }
    return;
  }
  const analysis: ProblemAnalysis = analyzeProblem(dataset, slug, readTopicTags(title), findDifficulty(title));
  latestAnalysis = analysis;
  latestTitle = title.textContent?.trim() ?? slug;
  latestDifficulty = findDifficulty(title);
  panel?.update(analysis, preferences);
}

function scheduleScan(): void {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    renderForCurrentProblem();
  });
}

function observePage(): void {
  if (observer) observer.disconnect();
  observer = new MutationObserver((mutations) => {
    const meaningful = mutations.some((mutation) => {
      const target = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement;
      if (target?.closest(".leetintel-panel")) return false;
      const changedNodes = [...Array.from(mutation.addedNodes), ...Array.from(mutation.removedNodes)];
      if (changedNodes.length && changedNodes.every((node) => {
        const elementNode = node instanceof Element ? node : node.parentElement;
        return Boolean(elementNode?.closest(".leetintel-panel"));
      })) return false;
      return true;
    });
    const panelWasRemoved = Boolean(panel && !panel.isMounted());
    if (meaningful || panelWasRemoved || getProblemSlug() !== activeSlug) scheduleScan();
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["class", "data-theme", "style"]
  });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes["leetintel.dataset.v1"]) {
    datasetPromise = null;
    try {
      dataset = changes["leetintel.dataset.v1"].newValue ? validateDataset(changes["leetintel.dataset.v1"].newValue) : null;
      dataReady = Boolean(dataset);
    } catch {
      dataset = null;
      dataReady = false;
    }
    if (dataset) scheduleScan();
    else void reloadDataset();
  }
  if (changes["leetintel.settings.v1"]) {
    const value = changes["leetintel.settings.v1"].newValue;
    if (value && typeof value === "object") {
      const settings = value as Partial<UserPreferences>;
      preferences = {
        collapsed: typeof settings.collapsed === "boolean" ? settings.collapsed : preferences.collapsed,
        sort: settings.sort ?? preferences.sort,
        theme: settings.theme ?? preferences.theme,
        selectedWindow: settings.selectedWindow ?? preferences.selectedWindow
      };
      scheduleScan();
    }
  }
});

async function reloadDataset(): Promise<void> {
  datasetPromise ??= loadDataset();
  dataset = await datasetPromise;
  dataReady = true;
  scheduleScan();
}

observePage();
scheduleScan();

// The bundled lookup is local and asynchronous; a failed load leaves LeetCode unchanged.
void reloadDataset().catch(() => {
  panel?.remove();
  panel = null;
});

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (!message || typeof message !== "object" || (message as { type?: string }).type !== "LEETINTEL_GET_ACTIVE_PROBLEM") return false;
  const slug = getProblemSlug();
  sendResponse({
    ok: Boolean(slug),
    title: latestTitle || slug,
    slug,
    difficulty: latestDifficulty,
    url: location.href,
    analysis: latestAnalysis
  });
  return false;
});

import { isSafeWebUrl } from './navigation.ts';

export type SuspendableTab = {
  id: string;
  url: string;
  incognito: boolean;
  loading: boolean;
  audible: boolean;
  inactiveSince: number | null;
};

export function effectiveTabSuspendMinutes(configuredMinutes: number, performanceMode: boolean) {
  if (!performanceMode) return configuredMinutes;
  return configuredMinutes === 0 ? 5 : Math.min(configuredMinutes, 5);
}

export function shouldSuspendTab(tab: SuspendableTab, activeTabId: string, minutes: number, now: number) {
  if (
    minutes <= 0 || tab.id === activeTabId || tab.incognito || tab.loading || tab.audible ||
    tab.inactiveSince === null || !isSafeWebUrl(tab.url)
  ) return false;
  return now - tab.inactiveSince >= minutes * 60_000;
}

// When the system runs low on memory the idle timer is too slow: close the
// oldest background tabs first, the cheapest ones to reload.
export function tabsToSuspendForMemory<T extends SuspendableTab>(
  tabs: T[],
  activeTabId: string,
  limit: number,
  isCurrentlyAudible: (tab: T) => boolean = () => false
): T[] {
  if (limit <= 0) return [];
  return tabs
    .filter((tab) => tab.id !== activeTabId && !tab.incognito && !tab.loading && !tab.audible && !isCurrentlyAudible(tab) && tab.inactiveSince !== null && isSafeWebUrl(tab.url))
    .sort((left, right) => left.inactiveSince! - right.inactiveSince!)
    .slice(0, limit);
}

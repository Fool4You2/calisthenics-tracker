// Everything a person saves lives in their browser, and browsers can clear it.

/**
 * iPhones and iPads delete what a website saved after about a week without a visit,
 * unless it's opened from the Home Screen. Every browser there works this way.
 */
export function mayBeDeleted(nav: Pick<Navigator, "userAgent" | "maxTouchPoints">, fromHomeScreen: boolean): boolean {
  const apple = /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1); // iPads say they're Macs
  return apple && !fromHomeScreen;
}

export const openedFromHomeScreen = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** Ask the browser not to clear the data when it runs low on space. It may say no, and that's fine. */
export async function askToKeep(storage: Pick<StorageManager, "persist" | "persisted"> | undefined): Promise<void> {
  try {
    if (storage && !(await storage.persisted())) await storage.persist();
  } catch {
    // Older browsers don't have this.
  }
}

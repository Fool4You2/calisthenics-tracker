import { describe, expect, it, vi } from "vitest";
import { askToKeep, mayBeDeleted } from "./keepSafe";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";

describe("who is told to add the app to the Home Screen", () => {
  it("is everyone on an iPhone or iPad who opened it in a browser", () => {
    expect(mayBeDeleted({ userAgent: IPHONE, maxTouchPoints: 5 }, false)).toBe(true);
    expect(mayBeDeleted({ userAgent: MAC, maxTouchPoints: 5 }, false)).toBe(true); // an iPad calls itself a Mac
  });
  it("isn't anyone who already opened it from the Home Screen, or uses something else", () => {
    expect(mayBeDeleted({ userAgent: IPHONE, maxTouchPoints: 5 }, true)).toBe(false);
    expect(mayBeDeleted({ userAgent: MAC, maxTouchPoints: 0 }, false)).toBe(false);
    expect(mayBeDeleted({ userAgent: ANDROID, maxTouchPoints: 5 }, false)).toBe(false);
  });
});

describe("asking the browser to keep the data", () => {
  it("asks once it isn't already kept", async () => {
    const persist = vi.fn(async () => true);
    await askToKeep({ persisted: async () => false, persist });
    expect(persist).toHaveBeenCalledOnce();
    await askToKeep({ persisted: async () => true, persist });
    expect(persist).toHaveBeenCalledOnce();
  });
  it("never gets in the way when the browser can't or won't", async () => {
    await expect(askToKeep(undefined)).resolves.toBeUndefined();
    await expect(askToKeep({ persisted: async () => { throw new Error("no"); }, persist: async () => true })).resolves.toBeUndefined();
  });
});

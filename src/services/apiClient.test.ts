import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiRequest,
  getAccessToken,
  getRefreshToken,
  setAuthFailureHandler,
  setTokens,
} from "./apiClient";
import { API_ENDPOINTS } from "../config/api";

const createMemoryStorage = () => {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
};

describe("apiClient cross-tab refresh coordination", () => {
  const originalWindow = globalThis.window;
  const originalNavigator = globalThis.navigator;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    const localStorage = createMemoryStorage();
    Object.defineProperty(globalThis, "window", {
      value: { localStorage, location: { protocol: "http:" } },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "document", {
      value: { cookie: "" },
      configurable: true,
      writable: true,
    });
    setAuthFailureHandler(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "navigator", {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
    globalThis.fetch = originalFetch;
  });

  it("reuses fresh accessToken rotated by another tab without firing duplicate /auth/refresh", async () => {
    setTokens("access-old", "refresh-old", "admin");
    const onAuthFail = vi.fn();
    setAuthFailureHandler(onAuthFail);

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const authHeader = (init?.headers as Record<string, string> | undefined)?.Authorization;
      if (url === API_ENDPOINTS.AUTH.ME && authHeader === "Bearer access-old") {
        // Simulate another tab completing refresh while our 401 was in flight
        setTokens("access-new-from-tab-a", "refresh-new-from-tab-a", "admin");
        return new Response(JSON.stringify({ success: false, error: { message: "Expired" } }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url === API_ENDPOINTS.AUTH.ME && authHeader === "Bearer access-new-from-tab-a") {
        return new Response(JSON.stringify({ success: true, data: { id: "u1" } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      throw new Error(`Unexpected fetch: ${url} (${authHeader})`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const result = (await apiRequest(API_ENDPOINTS.AUTH.ME)) as {
      success: boolean;
      data: { id: string };
    };

    expect(result.success).toBe(true);
    expect(result.data.id).toBe("u1");
    expect(onAuthFail).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.some(([u]) => u === API_ENDPOINTS.AUTH.REFRESH)).toBe(false);
    expect(getAccessToken()).toBe("access-new-from-tab-a");
    expect(getRefreshToken()).toBe("refresh-new-from-tab-a");
  });

  it("waits for active cross-tab localStorage refresh lock and uses updated token", async () => {
    Object.defineProperty(globalThis, "navigator", {
      value: {},
      configurable: true,
      writable: true,
    });
    setTokens("access-old", "refresh-old", "admin");
    const onAuthFail = vi.fn();
    setAuthFailureHandler(onAuthFail);

    // Simulate Tab A holding the cross-tab refresh lock
    window.localStorage.setItem(
      "unimate_refresh_lock",
      JSON.stringify({ id: "tab-a-lock", expiresAt: Date.now() + 5_000 }),
    );

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const authHeader = (init?.headers as Record<string, string> | undefined)?.Authorization;
      if (url === API_ENDPOINTS.AUTH.ME && authHeader === "Bearer access-old") {
        setTimeout(() => {
          setTokens("access-rotated", "refresh-rotated", "admin");
          window.localStorage.removeItem("unimate_refresh_lock");
        }, 60);
        return new Response(JSON.stringify({ success: false }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url === API_ENDPOINTS.AUTH.ME && authHeader === "Bearer access-rotated") {
        return new Response(JSON.stringify({ success: true, data: { ok: true } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const result = (await apiRequest(API_ENDPOINTS.AUTH.ME)) as { success: boolean };
    expect(result.success).toBe(true);
    expect(onAuthFail).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.some(([u]) => u === API_ENDPOINTS.AUTH.REFRESH)).toBe(false);
  });
});

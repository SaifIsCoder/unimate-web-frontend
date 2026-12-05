import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "./proxy";
import { SESSION_COOKIE } from "./lib/session";

const makeSessionCookie = (role: string, expOffsetMs = 60_000): string => {
  const payload = JSON.stringify({ role, exp: Date.now() + expOffsetMs });
  return Buffer.from(payload, "utf-8").toString("base64url");
};

const makeRequest = (
  urlPath: string,
  options: { cookie?: string; forwardedProto?: string } = {},
) => {
  const headers = new Headers();
  if (options.cookie) {
    headers.set("cookie", `${SESSION_COOKIE}=${options.cookie}`);
  }
  if (options.forwardedProto) {
    headers.set("x-forwarded-proto", options.forwardedProto);
  }
  return new NextRequest(new URL(urlPath, "http://localhost:3000"), { headers });
};

describe("proxy security headers and route gating", () => {
  it("applies hardened security headers to public pages and forwards a fresh nonce", () => {
    const response = proxy(makeRequest("/signin"));

    expect(response.status).toBe(200);
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(response.headers.get("X-DNS-Prefetch-Control")).toBe("off");
    expect(response.headers.get("Permissions-Policy")).toBe(
      "camera=(), microphone=(), geolocation=()",
    );

    const csp = response.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  });

  it("redirects unauthenticated protected requests to /signin with encoded next param and security headers", () => {
    const response = proxy(makeRequest("/admin/users?page=2"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/signin?next=%2Fadmin%2Fusers%3Fpage%3D2",
    );
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("redirects teachers away from /admin to /teacher", () => {
    const response = proxy(makeRequest("/admin", { cookie: makeSessionCookie("teacher") }));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/teacher");
  });

  it("redirects plain admins away from /admin/administrators to /admin", () => {
    const response = proxy(
      makeRequest("/admin/administrators", { cookie: makeSessionCookie("admin") }),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/admin");
  });

  it("allows super_admin on /admin/administrators", () => {
    const response = proxy(
      makeRequest("/admin/administrators", { cookie: makeSessionCookie("super_admin") }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
  });

  it("rejects forged student role cookies on protected routes", () => {
    const response = proxy(makeRequest("/admin", { cookie: makeSessionCookie("student") }));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/signin?next=%2Fadmin");
  });
});

describe("admin-dashboard repository security hygiene", () => {
  const rootDir = path.resolve(__dirname, "..");

  it("ignores all .env variants and private key/cert files while keeping .env.example", () => {
    const gitignore = fs.readFileSync(path.join(rootDir, ".gitignore"), "utf-8");
    const lines = gitignore.split(/\r?\n/).map((line) => line.trim());

    expect(lines).toContain(".env");
    expect(lines).toContain(".env.*");
    expect(lines).toContain("!.env.example");
    expect(lines).toContain("*.key");
    expect(lines).toContain("*.crt");
    expect(lines).toContain("*.pem");
    expect(lines).toContain("/.next/");
    expect(lines).toContain(".vercel");
  });

  it("provides a sanitized .env.example with no real secrets", () => {
    const envExample = fs.readFileSync(path.join(rootDir, ".env.example"), "utf-8");

    expect(envExample).toContain("NEXT_PUBLIC_API_BASE_URL=http://localhost:5000");
    expect(envExample).not.toMatch(/postgres(ql)?:\/\/[^:]+:[^@]+@/i);
    expect(envExample).not.toMatch(/BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY/);
  });
});

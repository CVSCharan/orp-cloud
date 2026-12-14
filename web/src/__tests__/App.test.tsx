import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";

describe("ORP Cloud Demo Account & Authenticated Routing", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/auth/me")) {
          return new Response(
            JSON.stringify({
              authenticated: false,
              user_id: null,
              email: null,
              role: "demo",
              has_byok_key: false,
              key_prefix: null,
            }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/demo/quota")) {
          return new Response(
            JSON.stringify({
              chats_used: 0,
              chats_max: 1,
              queries_used: 0,
              queries_max: 1,
              daily_demo_spend_usd: 0,
              daily_demo_cap_usd: 1,
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders Live Demo Account with view-only preview and hides internal role tabs", async () => {
    render(<App />);

    expect(screen.getByText("Live Demo Account")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "member View" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "admin View" })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Login as Demo User/i })).toBeInTheDocument();
    });
    expect(screen.getByText("FinOps Spend Gauge")).toBeInTheDocument();
    expect(screen.getByText("BYOK Key Vault")).toBeInTheDocument();
    expect(screen.getByText("Cloud Runner Queue")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "CLI Token" }));
    expect(screen.getByPlaceholderText(/Paste JWT Bearer token/i)).toBeInTheDocument();
  });

  it("shows SessionRestoreScreen instead of flashing landing page while restoring token", async () => {
    localStorage.setItem("orp_cloud_jwt", "valid.jwt.token");
    let resolveMe!: (value: Response) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/auth/me")) {
          return new Promise<Response>((resolve) => {
            resolveMe = resolve;
          });
        }
        return Promise.resolve(new Response(JSON.stringify({}), { status: 200 }));
      }),
    );

    render(<App />);
    expect(screen.getByText("Restoring ORP Cloud session")).toBeInTheDocument();
    expect(screen.queryByText("Live Demo Account")).not.toBeInTheDocument();

    resolveMe(
      new Response(
        JSON.stringify({
          authenticated: true,
          user_id: "u-1",
          email: "member@orp.cloud",
          role: "member",
          has_byok_key: false,
          key_prefix: null,
        }),
        { status: 200 },
      ),
    );

    await waitFor(() => {
      expect(screen.getByText("member@orp.cloud")).toBeInTheDocument();
    });
  });

  it("clears expired token on 401 and shows session-expired message", async () => {
    localStorage.setItem("orp_cloud_jwt", "expired.jwt.token");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/auth/me")) {
          return new Response(JSON.stringify({ detail: "Invalid token" }), { status: 401 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText(/Session expired — please sign in again/i)).toBeInTheDocument();
    });
    expect(localStorage.getItem("orp_cloud_jwt")).toBeNull();
  });

  it("shows offline recovery screen when network fails during token restoration", async () => {
    localStorage.setItem("orp_cloud_jwt", "valid.jwt.token");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/auth/me")) {
          throw new Error("Network down");
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("Unable to reach ORP Cloud API")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign Out" })).toBeInTheDocument();
  });

  it("never calls /api/admin/overview for member users and preserves deep-link hash", async () => {
    localStorage.setItem("orp_cloud_jwt", "member.jwt.token");
    window.location.hash = "#/byok";
    const calledUrls: string[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        calledUrls.push(url);
        if (url.endsWith("/api/auth/me")) {
          return new Response(
            JSON.stringify({
              authenticated: true,
              user_id: "u-mem",
              email: "member@orp.cloud",
              role: "member",
              has_byok_key: true,
              key_prefix: "sk-or-v1-...1234",
            }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/spend")) {
          return new Response(
            JSON.stringify({ monthly_spend_usd: 0.25, monthly_cap_usd: 15, recent_requests: [] }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/jobs")) {
          return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "BYOK & Routing" })).toBeInTheDocument();
    });
    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
    expect(calledUrls.some((u) => u.includes("/api/admin/overview"))).toBe(false);
    window.location.hash = "";
  });

  it("never reports BYOK removal success when DELETE /api/keys fails", async () => {
    localStorage.setItem("orp_cloud_jwt", "member.jwt.token");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/api/keys") && init?.method === "DELETE") {
          return new Response(JSON.stringify({ detail: "Vault unavailable" }), { status: 500 });
        }
        if (url.endsWith("/api/auth/me")) {
          return new Response(
            JSON.stringify({
              authenticated: true,
              user_id: "u-mem",
              email: "member@orp.cloud",
              role: "member",
              has_byok_key: true,
              key_prefix: "sk-or-v1-...1234",
            }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/spend")) {
          return new Response(
            JSON.stringify({ monthly_spend_usd: 0, monthly_cap_usd: 15, recent_requests: [] }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/jobs")) {
          return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Remove Key/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Remove Key/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm Remove/i }));

    await waitFor(() => {
      expect(screen.getByText("Vault unavailable")).toBeInTheDocument();
    });
    expect(screen.queryByText("BYOK key removed")).not.toBeInTheDocument();
  });
});

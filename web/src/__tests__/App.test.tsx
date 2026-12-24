import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

  it("renders marketing surface on #/ and separates login controls onto #/login", async () => {
    window.location.hash = "#/";
    render(<App />);

    expect(screen.getByText(/One control plane for your AI keys, routes, and spend/i)).toBeInTheDocument();
    expect(screen.getByText("Platform Ecosystem")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "ORP Gateway" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Login as Demo User/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "member View" })).not.toBeInTheDocument();

    expect(screen.getByText("ORP Cloud Console · v0.2.3")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "ORP Cloud (Self-Host)" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "ORP Gateway (Local CLI)" }));
    expect(screen.getByText(/uv tool install orp-gateway/i)).toBeInTheDocument();
    expect(screen.getByText(/Does ORP Cloud add any markup to OpenRouter token prices/i)).toBeInTheDocument();
    // Capabilities now stack vertically: all three stories render at once.
    expect(screen.getByText("01 · BYOK & Model Routing")).toBeInTheDocument();
    expect(screen.getByText("02 · Usage & FinOps")).toBeInTheDocument();
    expect(screen.getByText("03 · Remote MCP & CLI")).toBeInTheDocument();

    window.location.hash = "#/login";
    fireEvent(window, new HashChangeEvent("hashchange"));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Login as Demo User/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Use CLI \/ Bearer JWT Token/i }));
    expect(screen.getByPlaceholderText(/Paste JWT Bearer token/i)).toBeInTheDocument();
  });

  it("redirects unauthenticated console routes to #/login", async () => {
    window.location.hash = "#/dashboard";
    render(<App />);

    await waitFor(() => {
      expect(window.location.hash).toBe("#/login");
      expect(screen.getByText(/Sign in to your workspace/i)).toBeInTheDocument();
    });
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
      expect(screen.getByText("Unable to reach CVSTHRA Cloud API")).toBeInTheDocument();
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
    window.location.hash = "#/byok";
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

  it("restores #/admin deep link directly for admin users after auth hydration", async () => {
    localStorage.setItem("orp_cloud_jwt", "admin.jwt.token");
    window.location.hash = "#/admin";

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/auth/me")) {
          return new Response(
            JSON.stringify({
              authenticated: true,
              user_id: "u-adm",
              email: "admin@orp.cloud",
              role: "admin",
              has_byok_key: true,
              key_prefix: "sk-or-v1-...9999",
            }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/spend")) {
          return new Response(
            JSON.stringify({ monthly_spend_usd: 2.45, monthly_cap_usd: 15, recent_requests: [] }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/jobs")) {
          return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
        }
        if (url.endsWith("/api/admin/overview")) {
          return new Response(
            JSON.stringify({
              demo_daily_spend_usd: 0,
              demo_daily_cap_usd: 1,
              demo_quotas: [],
              users: [],
              jobs: [],
              recent_requests: [],
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Admin" })).toBeInTheDocument();
    });
    expect(within(screen.getByRole("complementary")).getByText("$2.4500")).toBeInTheDocument();
    window.location.hash = "";
  });

  it("shows Loading usage then Usage unavailable when /api/spend fails", async () => {
    localStorage.setItem("orp_cloud_jwt", "member.jwt.token");
    let resolveSpend!: (res: Response) => void;

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/auth/me")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                authenticated: true,
                user_id: "u-mem",
                email: "member@orp.cloud",
                role: "member",
                has_byok_key: false,
                key_prefix: null,
              }),
              { status: 200 },
            ),
          );
        }
        if (url.endsWith("/api/spend")) {
          return new Promise<Response>((resolve) => {
            resolveSpend = resolve;
          });
        }
        if (url.endsWith("/api/jobs")) {
          return Promise.resolve(new Response(JSON.stringify({ jobs: [] }), { status: 200 }));
        }
        return Promise.resolve(new Response(JSON.stringify({}), { status: 200 }));
      }),
    );

    render(<App />);
    const sidebar = await screen.findByRole("complementary");
    await waitFor(() => {
      expect(within(sidebar).getByText("Loading usage…")).toBeInTheDocument();
    });
    expect(within(sidebar).queryByText("$0.0000")).not.toBeInTheDocument();

    resolveSpend(new Response(JSON.stringify({ detail: "Spend DB error" }), { status: 500 }));
    await waitFor(() => {
      expect(within(sidebar).getByText("Usage unavailable")).toBeInTheDocument();
    });
  });

  it("locks body scroll and closes MobileDrawer on Escape", async () => {
    localStorage.setItem("orp_cloud_jwt", "member.jwt.token");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/auth/me")) {
          return new Response(
            JSON.stringify({
              authenticated: true,
              user_id: "u-mem",
              email: "member@orp.cloud",
              role: "member",
              has_byok_key: false,
              key_prefix: null,
            }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/spend")) {
          return new Response(
            JSON.stringify({ monthly_spend_usd: 1.0, monthly_cap_usd: 15, recent_requests: [] }),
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
    const openBtn = await screen.findByRole("button", { name: "Open navigation" });
    fireEvent.click(openBtn);

    expect(screen.getByRole("dialog", { name: "Console navigation" })).toBeInTheDocument();
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Console navigation" })).not.toBeInTheDocument();
    });
    expect(document.body.style.overflow).toBe("");
  });

  it("renders Dashboard with onboarding, real metrics, and empty recent activity", async () => {
    localStorage.setItem("orp_cloud_jwt", "member.jwt.token");
    window.location.hash = "#/dashboard";

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/auth/me")) {
          return new Response(
            JSON.stringify({
              authenticated: true,
              user_id: "u-mem",
              email: "member@orp.cloud",
              role: "member",
              has_byok_key: false,
              key_prefix: null,
            }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/spend")) {
          return new Response(
            JSON.stringify({ monthly_spend_usd: 1.25, monthly_cap_usd: 15, recent_requests: [] }),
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
      expect(screen.getByText("Complete workspace setup")).toBeInTheDocument();
    });
    expect(screen.getByText("Recent Requests (last 25)")).toBeInTheDocument();
    expect(screen.getByText("No recent requests")).toBeInTheDocument();
    expect(screen.getByText("Experimental")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Configure routing" })).toBeInTheDocument();
    window.location.hash = "";
  });

  it("shows Cloud Runner unavailable state when /api/jobs fails on Dashboard", async () => {
    localStorage.setItem("orp_cloud_jwt", "member.jwt.token");
    window.location.hash = "#/dashboard";

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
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
            JSON.stringify({ monthly_spend_usd: 0.5, monthly_cap_usd: 15, recent_requests: [] }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/jobs")) {
          return new Response(JSON.stringify({ detail: "Jobs unavailable" }), { status: 500 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("Cloud Runner job status unavailable.")).toBeInTheDocument();
    });
    expect(screen.queryByText("No sandbox inspection jobs queued yet.")).not.toBeInTheDocument();
    window.location.hash = "";
  });

  it("handles /api/spend network rejection independently while /api/jobs succeeds", async () => {
    localStorage.setItem("orp_cloud_jwt", "member.jwt.token");
    window.location.hash = "#/dashboard";

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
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
          throw new Error("Spend network error");
        }
        if (url.endsWith("/api/jobs")) {
          return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("Unable to load monthly usage")).toBeInTheDocument();
    });
    expect(screen.getByText("No sandbox inspection jobs queued yet.")).toBeInTheDocument();
    expect(within(screen.getByRole("complementary")).getByText("Usage unavailable")).toBeInTheDocument();
    window.location.hash = "";
  });

  it("handles /api/jobs network rejection independently while /api/spend succeeds", async () => {
    localStorage.setItem("orp_cloud_jwt", "member.jwt.token");
    window.location.hash = "#/dashboard";

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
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
            JSON.stringify({ monthly_spend_usd: 1.25, monthly_cap_usd: 15, recent_requests: [] }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/jobs")) {
          throw new Error("Jobs network error");
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("Cloud Runner job status unavailable.")).toBeInTheDocument();
    });
    expect(within(screen.getByRole("complementary")).getByText("$1.2500")).toBeInTheDocument();
    window.location.hash = "";
  });

  it("handles both /api/spend and /api/jobs rejecting without getting stuck in loading", async () => {
    localStorage.setItem("orp_cloud_jwt", "member.jwt.token");
    window.location.hash = "#/dashboard";

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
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
        if (url.endsWith("/api/spend") || url.endsWith("/api/jobs")) {
          throw new Error("Network offline");
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("Unable to load monthly usage")).toBeInTheDocument();
      expect(screen.getByText("Cloud Runner job status unavailable.")).toBeInTheDocument();
    });
    expect(screen.queryByText("Loading sandbox jobs…")).not.toBeInTheDocument();
    window.location.hash = "";
  });

  it("hides UsagePage empty state on failure and recovers to ready on Retry", async () => {
    localStorage.setItem("orp_cloud_jwt", "member.jwt.token");
    window.location.hash = "#/usage";
    let spendCalls = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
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
          spendCalls += 1;
          if (spendCalls === 1) {
            return new Response(JSON.stringify({ detail: "DB timeout" }), { status: 500 });
          }
          return new Response(
            JSON.stringify({ monthly_spend_usd: 3.0, monthly_cap_usd: 15, recent_requests: [] }),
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
      expect(screen.getByText("Unable to load usage ledger")).toBeInTheDocument();
    });
    expect(screen.queryByText("No requests logged yet")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByText("No requests logged yet")).toBeInTheDocument();
    });
    expect(within(screen.getByRole("complementary")).getByText("$3.0000")).toBeInTheDocument();
    window.location.hash = "";
  });
});

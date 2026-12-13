import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";

describe("ORP Cloud Console Role Views", () => {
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

  it("renders Demo View quotas and switches cleanly between Member and Admin views", async () => {
    render(<App />);

    expect(screen.getByText("ORP Cloud Console")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText("0 / 1").length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getByRole("button", { name: /Send Demo Chat/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "member View" }));
    expect(screen.getByText("BYOK Vault (AES-256-GCM)")).toBeInTheDocument();
    expect(screen.getByText(/Always-On Cloud Runner/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "admin View" }));
    expect(screen.getByText(/Admin role required/i)).toBeInTheDocument();
  });
});

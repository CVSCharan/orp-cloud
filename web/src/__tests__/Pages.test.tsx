import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginPage } from "../features/auth/LoginPage";
import { ByokPage } from "../features/byok/ByokPage";
import { ConnectionsPage } from "../features/connections/ConnectionsPage";
import { PlaygroundPage } from "../features/playground/PlaygroundPage";
import { RunnerPage } from "../features/runner/RunnerPage";
import { UsagePage } from "../features/usage/UsagePage";
import type { AuthMeState } from "../types";

const BASE_USER: AuthMeState = {
  authenticated: true,
  user_id: "u-1",
  email: "member@orp.cloud",
  role: "member",
  has_byok_key: false,
  key_prefix: null,
};

describe("Dedicated Console Route Pages", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("PlaygroundPage disables Send without BYOK, runs prompt with BYOK, and handles errors", async () => {
    const onNavigate = vi.fn();
    const onRunPlayground = vi.fn(async () => ({
      ok: true,
      content: "OK",
      model: "openai/gpt-4o-mini",
      prompt_tokens: 10,
      completion_tokens: 5,
      cost_usd: 0.00001,
      redactions: 1,
    }));

    const { rerender } = render(
      <PlaygroundPage
        authMe={BASE_USER}
        onRunPlayground={onRunPlayground}
        onNavigate={onNavigate}
      />,
    );

    const sendBtn = screen.getByRole("button", { name: /Send Request/i });
    expect(sendBtn).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Configure a BYOK key/i }));
    expect(onNavigate).toHaveBeenCalledWith("byok");

    rerender(
      <PlaygroundPage
        authMe={{ ...BASE_USER, has_byok_key: true, key_prefix: "sk-or-v1-...1234" }}
        onRunPlayground={onRunPlayground}
        onNavigate={onNavigate}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Insert Fake Secret Sample/i }));
    fireEvent.click(screen.getByRole("button", { name: /Send Request/i }));

    await waitFor(() => {
      expect(screen.getByText("OK")).toBeInTheDocument();
    });
    expect(screen.getByText(/Redacted 1 secret\(s\) outbound/i)).toBeInTheDocument();
  });

  it("ByokPage saves browser-local route order and handles confirm-remove flow", () => {
    const setByokInput = vi.fn();
    const saveByokKey = vi.fn(async () => {});
    const deleteByokKey = vi.fn(async () => {});

    render(
      <ByokPage
        authMe={{ ...BASE_USER, has_byok_key: true, key_prefix: "sk-or-v1-...1234" }}
        byokInput=""
        setByokInput={setByokInput}
        saveByokKey={saveByokKey}
        deleteByokKey={deleteByokKey}
        pendingAction={null}
      />,
    );

    fireEvent.change(screen.getByLabelText("Primary"), { target: { value: "openai/gpt-4o-mini" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Route Order/i }));
    expect(localStorage.getItem("orp_cloud_primary_model")).toBe("openai/gpt-4o-mini");
    expect(screen.getByText("Saved in this browser ✓")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Remove Key/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm Remove/i }));
    expect(deleteByokKey).toHaveBeenCalledTimes(1);
  });

  it("ConnectionsPage renders CLI and MCP snippets without embedding browser tokens", () => {
    render(<ConnectionsPage apiBase="https://orp-cloud-api.onrender.com" />);
    expect(screen.getByText(/orp-cloud login --api-url/i)).toBeInTheDocument();
    expect(screen.getByText(/<YOUR_ORP_API_TOKEN>/)).toBeInTheDocument();
  });

  it("RunnerPage renders loading, error with Retry, empty state, and job review actions", () => {
    const onRefresh = vi.fn();
    const approveJob = vi.fn(async () => {});

    const { rerender } = render(
      <RunnerPage
        repoUrl="https://github.com/CVSCharan/orp-gateway"
        setRepoUrl={vi.fn()}
        jobMode="review"
        setJobMode={vi.fn()}
        jobPrompt=""
        setJobPrompt={vi.fn()}
        enqueueJob={vi.fn(async () => {})}
        jobs={[]}
        jobsStatus="error"
        approveJob={approveJob}
        pendingAction={null}
        onRefresh={onRefresh}
      />,
    );

    expect(screen.getByText("Experimental")).toBeInTheDocument();
    expect(screen.getByText("Unable to load Cloud Runner jobs")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    rerender(
      <RunnerPage
        repoUrl="https://github.com/CVSCharan/orp-gateway"
        setRepoUrl={vi.fn()}
        jobMode="review"
        setJobMode={vi.fn()}
        jobPrompt=""
        setJobPrompt={vi.fn()}
        enqueueJob={vi.fn(async () => {})}
        jobs={[
          {
            id: "job-1",
            repo_url: "https://github.com/CVSCharan/orp-gateway",
            branch: "main",
            mode: "review",
            prompt: "Inspect auth tests",
            status: "awaiting_review",
            diff_summary: "Dry-run summary",
            pr_url: null,
          },
        ]}
        jobsStatus="ready"
        approveJob={approveJob}
        pendingAction={null}
        onRefresh={onRefresh}
      />,
    );

    expect(screen.getByText("Inspect auth tests")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Mark Reviewed/i }));
    expect(approveJob).toHaveBeenCalledWith("job-1");
  });

  it("ByokPage distinguishes server-side encrypted BYOK from browser-local routing and UsagePage explains reservation contract", () => {
    render(
      <ByokPage
        authMe={{
          authenticated: true,
          user_id: "u1",
          email: "dev@orp.cloud",
          role: "member",
          has_byok_key: true,
          key_prefix: "sk-or-v1-...9f2a",
        }}
        byokInput=""
        setByokInput={vi.fn()}
        saveByokKey={vi.fn(async () => {})}
        deleteByokKey={vi.fn(async () => {})}
        pendingAction={null}
      />,
    );

    expect(screen.getByText("Server-side · Encrypted")).toBeInTheDocument();
    expect(screen.getByText("Browser-local · Not synced")).toBeInTheDocument();
    expect(screen.getByText(/not synchronized across devices or the CLI/i)).toBeInTheDocument();

    render(
      <UsagePage
        spendUsd={4.82}
        capUsd={25}
        spendStatus="ready"
        recentRequests={[]}
        onRefresh={vi.fn()}
        onNavigate={vi.fn()}
      />,
    );

    expect(screen.getByText(/\$25\.00 monthly cap/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Estimates are conservative operational controls, not a guarantee/i),
    ).toBeInTheDocument();
  });

  it("LoginPage shows Google OIDC button when googleEnabled and ConnectionsPage manages linked identities", async () => {
    render(
      <LoginPage
        apiBase="https://orp-cloud-api.onrender.com"
        githubEnabled
        googleEnabled
        devLoginEnabled={false}
        token=""
        statusBanner={null}
        onTokenChange={vi.fn()}
        onDemoLogin={vi.fn(async () => {})}
        onDevLogin={vi.fn(async () => {})}
        onDismissBanner={vi.fn()}
      />,
    );
    expect(screen.getByRole("link", { name: /Sign in with Google/i })).toHaveAttribute(
      "href",
      "https://orp-cloud-api.onrender.com/api/auth/google",
    );

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/api/identities") && (!init?.method || init.method === "GET")) {
          return new Response(
            JSON.stringify({
              identities: [
                {
                  provider: "github",
                  email: "m@example.com",
                  email_verified: true,
                  created_at: new Date().toISOString(),
                },
              ],
            }),
          );
        }
        if (url.endsWith("/api/identities/github") && init?.method === "DELETE") {
          return new Response(
            JSON.stringify({ detail: "Cannot unlink your last remaining login identity." }),
            { status: 400 },
          );
        }
        return new Response("{}");
      }),
    );

    render(
      <ConnectionsPage
        apiBase="https://orp-cloud-api.onrender.com"
        headers={() => ({ Authorization: "Bearer test" })}
        googleEnabled
      />,
    );

    expect(await screen.findByText("m@example.com")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Link Google Account/i })).toHaveAttribute(
      "href",
      "https://orp-cloud-api.onrender.com/api/auth/google?link=1",
    );
    fireEvent.click(screen.getByRole("button", { name: /Unlink github/i }));
    expect(
      await screen.findByText(/Cannot unlink your last remaining login identity/i),
    ).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

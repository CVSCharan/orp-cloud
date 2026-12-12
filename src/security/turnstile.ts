const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verifyTurnstileToken(opts: {
  secretKey: string;
  token: string | null | undefined;
  fetchImpl?: typeof fetch;
}): Promise<boolean> {
  if (!opts.secretKey.trim()) {
    return true;
  }
  const token = opts.token?.trim();
  if (!token) {
    return false;
  }
  const fetchFn = opts.fetchImpl ?? fetch;
  const body = new URLSearchParams({
    secret: opts.secretKey,
    response: token,
  });
  const res = await fetchFn(TURNSTILE_VERIFY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!res.ok) {
    return false;
  }
  const data = (await res.json()) as { success?: boolean };
  return Boolean(data.success);
}

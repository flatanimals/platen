/**
 * Post-deploy smoke check (pilot gate G4, docs/eng/smoke-check.md).
 *
 *   SMOKE_BASE_URL=https://goplaten.com \
 *   SMOKE_USER_EMAIL=... SMOKE_USER_PASSWORD=... npm run smoke
 *
 * Host-agnostic: talks to the deployed app over HTTP only (no DB access, no
 * host CLI). Signs in as the dedicated smoke tenant (scripts/create-smoke-tenant.ts),
 * never a demo or real tenant. Checks, in order:
 *   1. GET /signin returns 200.
 *   2. Auth.js Credentials sign-in (CSRF token, then the callback); /dashboard
 *      returns 200 and is not a redirect to /signin. Then, before anything is
 *      written, GET /api/account must name the smoke tenant (SMOKE_TENANT_NAME);
 *      any other account, including a fresh real tenant with zero projects, is
 *      refused. The older "no non-smoke projects" check still runs as a second rail.
 *   3. One PDF through the worker, the production path: create a throwaway
 *      project in the smoke tenant, POST /api/projects/{id}/pdf-async, poll
 *      /api/jobs/{id} until completed, download it and check the %PDF magic bytes.
 *      The project is deleted afterwards. The job row and the stored file stay
 *      under the smoke tenant (jobs.account_id, tenants/<smoke account>/...).
 *
 * Exit 0 when every check passes. Otherwise prints one line, "SMOKE FAIL: <reason>",
 * and exits 1. The whole run is capped at SMOKE_TIMEOUT_MS (default 120 s).
 */

import { accountNameRefusal, foreignProjectRefusal, SMOKE_PROJECT_PREFIX } from "../src/lib/smoke-guard";

const TOTAL_TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS || 120_000);
const REQUEST_TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 1_000;
const PROJECT_PREFIX = SMOKE_PROJECT_PREFIX;
const startedAt = Date.now();

class SmokeError extends Error {}

function fail(reason: string): never {
  throw new SmokeError(reason);
}

function log(msg: string) {
  const s = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(`[smoke +${s}s] ${msg}`);
}

function env(name: string): string {
  const v = process.env[name];
  if (!v) fail(`${name} is not set`);
  return v;
}

let BASE = "";
let EMAIL = "";
let PASSWORD = "";

function loadConfig() {
  BASE = env("SMOKE_BASE_URL").replace(/\/+$/, "");
  EMAIL = env("SMOKE_USER_EMAIL");
  PASSWORD = env("SMOKE_USER_PASSWORD");
  // The smoke check must never sign in as a demo seed login.
  if (/@demo\.platen\.app$/i.test(EMAIL)) {
    fail(`SMOKE_USER_EMAIL ${EMAIL} is a demo seed login; use the dedicated smoke tenant`);
  }
}

/** Minimal cookie jar for the app's own origin. */
const jar = new Map<string, string>();

function storeCookies(res: Response) {
  for (const c of res.headers.getSetCookie()) {
    const [pair] = c.split(";");
    const i = pair.indexOf("=");
    if (i <= 0) continue;
    const name = pair.slice(0, i).trim();
    const value = pair.slice(i + 1).trim();
    if (value === "" || /;\s*max-age=0/i.test(c)) jar.delete(name);
    else jar.set(name, value);
  }
}

function cookieHeader(): string {
  return Array.from(jar, ([k, v]) => `${k}=${v}`).join("; ");
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(path, BASE + "/");
  const sameOrigin = url.origin === new URL(BASE).origin;
  const headers = new Headers(init.headers);
  if (sameOrigin && jar.size > 0) headers.set("cookie", cookieHeader());
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (e) {
    fail(`${init.method || "GET"} ${url.pathname} failed: ${(e as Error).message}`);
  }
  if (sameOrigin) storeCookies(res);
  return res;
}

async function json<T = any>(res: Response, what: string): Promise<T> {
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    fail(`${what}: expected JSON, got HTTP ${res.status} "${text.slice(0, 80).replace(/\s+/g, " ")}"`);
  }
}

function isSigninRedirect(res: Response): boolean {
  const loc = res.headers.get("location") || "";
  return res.status >= 300 && res.status < 400 && /\/signin|\/api\/auth\/signin/.test(loc);
}

async function checkSigninPage() {
  const res = await request("/signin");
  if (res.status !== 200) fail(`GET /signin returned ${res.status}, expected 200`);
  await res.arrayBuffer();
  log("1/3 GET /signin 200");
}

async function checkSignIn() {
  const csrfRes = await request("/api/auth/csrf");
  if (csrfRes.status !== 200) fail(`GET /api/auth/csrf returned ${csrfRes.status}`);
  const { csrfToken } = await json<{ csrfToken?: string }>(csrfRes, "GET /api/auth/csrf");
  if (!csrfToken) fail("GET /api/auth/csrf returned no csrfToken");

  const body = new URLSearchParams({
    csrfToken,
    email: EMAIL,
    password: PASSWORD,
    callbackUrl: `${BASE}/dashboard`,
  });
  const cb = await request("/api/auth/callback/credentials", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  await cb.arrayBuffer();
  const loc = cb.headers.get("location") || "";
  const hasSession = Array.from(jar.keys()).some((k) => /(^|\.)(authjs|next-auth)\.session-token/.test(k));
  if (/error=/.test(loc) || !hasSession) {
    fail(`sign-in as ${EMAIL} failed (HTTP ${cb.status}${loc ? ` -> ${loc.replace(BASE, "")}` : ""}, no session cookie)`);
  }

  const sess = await json<{ user?: { email?: string } }>(await request("/api/auth/session"), "GET /api/auth/session");
  if (sess?.user?.email?.toLowerCase() !== EMAIL.toLowerCase()) {
    fail(`session is not for ${EMAIL} (got ${sess?.user?.email ?? "no user"})`);
  }

  // Safety rail 1: the session's account must be the smoke tenant, by name.
  // Checked before anything is created, so a real tenant (even a fresh one with
  // zero projects) never gains a smoke project, job row or stored PDF.
  const acctRes = await request("/api/account");
  if (acctRes.status !== 200) {
    await acctRes.arrayBuffer();
    fail(`GET /api/account returned ${acctRes.status}; cannot confirm this is the smoke tenant`);
  }
  const { account } = await json<{ account?: { name?: unknown } }>(acctRes, "GET /api/account");
  const notSmoke = accountNameRefusal(account?.name);
  if (notSmoke) fail(notSmoke);

  const dash = await request("/dashboard");
  await dash.arrayBuffer();
  if (isSigninRedirect(dash)) fail("GET /dashboard redirected to sign-in after signing in");
  if (dash.status !== 200) fail(`GET /dashboard returned ${dash.status}, expected 200`);
  log(`2/3 signed in as ${EMAIL} (smoke tenant); GET /dashboard 200`);
}

async function checkPdf() {
  // Safety rail 2 (second check after the account-name guard): the smoke tenant
  // holds no real work. Any project that isn't ours means stop before writing.
  const list = await json<{ projects?: { id: string; name: string }[] }>(
    await request("/api/projects"),
    "GET /api/projects"
  );
  const foreign = foreignProjectRefusal(EMAIL, list.projects ?? []);
  if (foreign) fail(foreign);

  const itemsRes = await request("/api/items");
  if (itemsRes.status !== 200) fail(`GET /api/items returned ${itemsRes.status}`);
  const { items } = await json<{ items?: { id: string }[] }>(itemsRes, "GET /api/items");
  if (!items?.length) fail("smoke tenant has no items; run scripts/create-smoke-tenant.ts");

  const created = await request("/api/projects", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: `${PROJECT_PREFIX} ${new Date().toISOString()}` }),
  });
  const { project } = await json<{ project?: { id: string } }>(created, "POST /api/projects");
  if (created.status !== 200 || !project?.id) fail(`POST /api/projects returned ${created.status}`);
  const projectId = project.id;

  let pdfError: unknown;
  try {
    const add = await request(`/api/projects/${projectId}/items`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ itemIds: [items[0].id], quantity: 1 }),
    });
    await add.arrayBuffer();
    if (add.status !== 200) fail(`POST /api/projects/{id}/items returned ${add.status}`);

    const enq = await request(`/api/projects/${projectId}/pdf-async`, { method: "POST" });
    const job = await json<{ jobId?: string; error?: string }>(enq, "POST /api/projects/{id}/pdf-async");
    if (enq.status !== 200 || !job.jobId) {
      fail(`POST /api/projects/{id}/pdf-async returned ${enq.status}${job.error ? `: ${job.error}` : ""}`);
    }
    log(`3/3 enqueued pdf.render job ${job.jobId}`);

    let status = "pending";
    let downloadUrl: string | undefined;
    while (true) {
      const remaining = TOTAL_TIMEOUT_MS - (Date.now() - startedAt) - 10_000; // keep 10 s for download and cleanup
      if (remaining <= 0) {
        fail(
          `PDF job ${job.jobId} still '${status}' after ${Math.round((Date.now() - startedAt) / 1000)}s; is the worker running?`
        );
      }
      const st = await json<{ status: string; error?: string; downloadUrl?: string }>(
        await request(`/api/jobs/${job.jobId}`),
        "GET /api/jobs/{id}"
      );
      status = st.status;
      if (status === "failed") fail(`PDF job ${job.jobId} failed: ${st.error ?? "no error message"}`);
      if (status === "completed") {
        downloadUrl = st.downloadUrl;
        break;
      }
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    }
    if (!downloadUrl) fail(`PDF job ${job.jobId} completed without a downloadUrl`);

    const file = await request(downloadUrl);
    if (file.status !== 200) fail(`PDF download returned ${file.status}`);
    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.length === 0) fail("PDF download is empty");
    if (bytes.subarray(0, 4).toString("latin1") !== "%PDF") {
      fail(`PDF download is not a PDF (starts with ${JSON.stringify(bytes.subarray(0, 8).toString("latin1"))})`);
    }
    log(`3/3 PDF rendered by the worker: ${bytes.length} bytes, %PDF header OK`);
  } catch (e) {
    pdfError = e;
  }

  // Always delete the throwaway project, pass or fail.
  const del = await request(`/api/projects/${projectId}`, { method: "DELETE" });
  await del.arrayBuffer();
  if (pdfError) throw pdfError;
  if (del.status !== 200) fail(`DELETE /api/projects/{id} returned ${del.status}; smoke project left behind`);
  log("cleanup: smoke project deleted");
}

async function main() {
  loadConfig();
  log(`target ${BASE}`);
  await checkSigninPage();
  await checkSignIn();
  await checkPdf();
  log("PASS");
}

const timer = setTimeout(() => {
  console.error(`SMOKE FAIL: timed out after ${TOTAL_TIMEOUT_MS / 1000}s`);
  process.exit(1);
}, TOTAL_TIMEOUT_MS);

main()
  .then(() => {
    clearTimeout(timer);
    process.exit(0);
  })
  .catch((e) => {
    const reason = e instanceof SmokeError ? e.message : `unexpected error: ${(e as Error)?.message ?? e}`;
    console.error(`SMOKE FAIL: ${reason}`);
    process.exit(1);
  });

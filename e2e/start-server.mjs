import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const setup = process.env.DIARY_E2E_SETUP === "1";
const host = "127.0.0.1";
const port = 3178;
const liveUrl = setup ? undefined : process.env.SUPABASE_TEST_URL;
const liveKey = process.env.SUPABASE_TEST_PUBLISHABLE_KEY;
if (liveUrl) {
  const url = new URL(liveUrl);
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    throw new Error("SUPABASE_TEST_URL must point to an isolated local Supabase stack.");
  }
  if (!liveKey || !process.env.SUPABASE_TEST_EMAIL || !process.env.SUPABASE_TEST_PASSWORD) {
    throw new Error("Set SUPABASE_TEST_PUBLISHABLE_KEY, SUPABASE_TEST_EMAIL, and SUPABASE_TEST_PASSWORD for the local fixture account.");
  }
}
const owner = { id: randomUUID(), email: "owner@example.test", app_metadata: {}, user_metadata: {}, aud: "authenticated" };
const entries = new Map();
const expiresAt = Math.floor(Date.now() / 1000) + 3600;
const jwtPart = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
// The fixture validates this test-only token at its own Auth endpoint.
const token = `${jwtPart({ alg: "HS256", typ: "JWT" })}.${jwtPart({ sub: owner.id, exp: expiresAt, role: "authenticated" })}.dGVzdA`;

function json(response, status, data) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(data));
}

async function requestBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function selected(row, url) {
  const columns = url.searchParams.get("select")?.split(",");
  return columns ? Object.fromEntries(columns.map((column) => [
    column, column === "preview" ? row.content_text.slice(0, 160) : row[column],
  ])) : row;
}

async function handle(request, response) {
  const url = new URL(request.url, `http://${host}:${port}`);
  if (url.pathname === "/auth/v1/token" && request.method === "POST") {
    const { email, password } = await requestBody(request);
    if (email !== owner.email || password !== "local-test-password") {
      return json(response, 400, { message: "Invalid fixture credentials" });
    }
    return json(response, 200, {
      access_token: token, refresh_token: "test-refresh", token_type: "bearer",
      expires_in: 3600, expires_at: expiresAt, user: owner,
    });
  }

  if (request.headers.authorization !== `Bearer ${token}`) {
    return json(response, 401, { message: "Fixture sign-in required" });
  }
  if (url.pathname === "/auth/v1/user") return json(response, 200, owner);
  if (url.pathname === "/auth/v1/logout") { response.writeHead(204); return response.end(); }
  if (url.pathname === "/rest/v1/user_preferences") return json(response, 200, []);
  if (url.pathname !== "/rest/v1/entries") return json(response, 404, { message: "Unknown fixture route" });

  if (request.method === "POST") {
    const body = await requestBody(request);
    const id = body.id ?? randomUUID();
    if (entries.has(id)) return json(response, 201, []);
    const timestamp = new Date().toISOString();
    const entry = { ...body, id, title: "", revision: 0, content_text: "", created_at: timestamp, updated_at: timestamp };
    entries.set(id, entry);
    return json(response, 201, selected(entry, url));
  }

  const idFilter = url.searchParams.get("id");
  const ownerFilter = url.searchParams.get("user_id");
  const revisionFilter = url.searchParams.get("revision");
  const searchFilter = url.searchParams.get("or")?.match(/^\(title\.imatch\.("[^"]*"),/);
  const term = searchFilter ? JSON.parse(searchFilter[1]).slice(4).toLowerCase() : "";
  const rows = [...entries.values()].filter((entry) => (
    (!idFilter || idFilter === `eq.${entry.id}`) &&
    (!ownerFilter || ownerFilter === `eq.${entry.user_id}`) &&
    (!revisionFilter || revisionFilter === `eq.${entry.revision}`) &&
    (!term || `${entry.title} ${entry.content_text}`.toLowerCase().includes(term))
  ));
  if (request.method === "PATCH") {
    const updates = await requestBody(request);
    for (const entry of rows) Object.assign(entry, updates, { updated_at: new Date().toISOString() });
  }
  return json(response, 200, rows.map((entry) => selected(entry, url)));
}

const mock = createServer((request, response) => {
  handle(request, response).catch((error) => {
    console.error(error);
    json(response, 500, { message: "Fixture request failed" });
  });
});

if (!setup && !liveUrl) await new Promise((resolve) => mock.listen(port, host, resolve));

const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", host, "--port", "3177"], {
  env: {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: setup ? " " : liveUrl ?? `http://${host}:${port}`,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: setup ? " " : liveUrl ? liveKey : "playwright-fixture-key",
  },
  stdio: "inherit",
});

app.on("exit", (code) => { mock.close(); process.exitCode = code ?? 1; });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => app.kill(signal));

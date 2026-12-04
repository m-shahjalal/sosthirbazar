#!/usr/bin/env node
// Creates (or resets the password of) an admin user, since public sign-up is disabled.
//   pnpm auth:create-owner -- --email owner@example.com --name "Owner" [--role owner|staff] [--remote] [--env dev|staging|production]
// The database name comes from wrangler.jsonc (top level, or the --env block). The password is read from the ADMIN_PASSWORD env var, or prompted for (min 10 chars).
// It is hashed with Better Auth's own hasher and written to D1 through wrangler.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";

import { hashPassword } from "better-auth/crypto";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? undefined : args[i + 1];
};
const email = flag("email")?.trim().toLowerCase();
const name = flag("name")?.trim() || email?.split("@")[0];
const role = flag("role") ?? "owner";
const remote = args.includes("--remote");
const envName = flag("env");

if (!email || !email.includes("@") || !["owner", "staff"].includes(role)) {
  console.error(
    "Usage: auth:create-owner -- --email <email> [--name <name>] [--role owner|staff] [--remote] [--env <name>]",
  );
  process.exit(1);
}

/** The D1 database name from wrangler.jsonc, for the top level or an `--env` block (never hardcoded). */
function databaseName() {
  const file = join(
    dirname(fileURLToPath(import.meta.url)),
    "..",
    "wrangler.jsonc",
  );
  // Drop // and /* */ comments but leave strings (which contain "http://") alone.
  const text = readFileSync(file, "utf8").replace(
    /("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    (_, str) => str ?? "",
  );
  const config = JSON.parse(text.replace(/,(\s*[}\]])/g, "$1"));
  const scope = envName ? config.env?.[envName] : config;
  const name = scope?.d1_databases?.[0]?.database_name;
  if (!name) {
    console.error(
      `No D1 database found in wrangler.jsonc${envName ? ` for --env ${envName}` : ""}.`,
    );
    process.exit(1);
  }
  return name;
}

async function readPassword() {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) =>
    rl.question(
      "Password (min 10 chars, shown as typed): ",
      (a) => (rl.close(), resolve(a)),
    ),
  );
}

const password = await readPassword();
if (password.length < 10 || password.length > 128) {
  console.error("Password must be 10 to 128 characters.");
  process.exit(1);
}

const q = (v) => `'${String(v).replaceAll("'", "''")}'`;
const now = Date.now();
const hash = await hashPassword(password);
const id = randomBytes(16).toString("hex");
const accountId = randomBytes(16).toString("hex");

const sql = `
INSERT INTO user (id, name, email, email_verified, role, created_at, updated_at)
VALUES (${q(id)}, ${q(name)}, ${q(email)}, 1, ${q(role)}, ${now}, ${now})
ON CONFLICT(email) DO UPDATE SET role = excluded.role, name = excluded.name, updated_at = excluded.updated_at;
DELETE FROM account WHERE provider_id = 'credential' AND user_id = (SELECT id FROM user WHERE email = ${q(email)});
INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
SELECT ${q(accountId)}, id, 'credential', id, ${q(hash)}, ${now}, ${now} FROM user WHERE email = ${q(email)};
DELETE FROM session WHERE user_id = (SELECT id FROM user WHERE email = ${q(email)});
`;

const dir = mkdtempSync(join(tmpdir(), "bagdad-auth-"));
const file = join(dir, "user.sql");
writeFileSync(file, sql);
const database = databaseName();
const result = spawnSync(
  "npx",
  [
    "wrangler",
    "d1",
    "execute",
    database,
    ...(envName ? ["--env", envName] : []),
    remote ? "--remote" : "--local",
    "--file",
    file,
  ],
  { stdio: "inherit" },
);
rmSync(dir, { recursive: true, force: true });
if (result.status !== 0) process.exit(result.status ?? 1);
console.log(
  `${role} ${email} is ready (${database}, ${remote ? "remote" : "local"}).`,
);

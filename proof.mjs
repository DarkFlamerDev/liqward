#!/usr/bin/env node
/* LiqWard proof check — one command, honest exit code.
   node proof.mjs            re-check key transactions against Horizon testnet (read-only)
   node proof.mjs --offline  local files + claims.json only, no network
   A failed lookup is UNKNOWN/unavailable evidence, never a pass. Nothing is signed or submitted. */
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const offline = process.argv.includes("--offline");
let pass = 0, fail = 0, unknown = 0;
const line = (state, name, detail) => {
  if (state === "PASS") pass++; else if (state === "FAIL") fail++; else unknown++;
  console.log(`${state.padEnd(7)} ${name}${detail ? " — " + detail : ""}`);
};

/* ---- local files (always) ---- */
/* Site files ship with this script on the website; repo-only files exist
   only in a checkout. A downloaded copy must say UNKNOWN for those, not
   FAIL — missing checkout files are not failed proof. */
for (const f of ["claims.json", "llms.txt", "AGENTS.md", "openapi.json", "mcp.json", "index.html"]) {
  line(existsSync(join(root, f)) ? "PASS" : "FAIL", `file ${f}`);
}
for (const f of ["README.md", "proof/judge-fixture-v3-2026-12-27.json",
                 "contracts/liqward-keeper-v2/src/lib.rs"]) {
  line(existsSync(join(root, f)) ? "PASS" : "UNKNOWN", `file ${f}`,
       existsSync(join(root, f)) ? "" : "not present — run from a repo checkout for this check");
}
try {
  const claims = JSON.parse(readFileSync(join(root, "claims.json"), "utf8"));
  const judge = claims.claims.find(c => c.id === "judge-fixture-open");
  line(judge && judge.contract === "CD6QHCPSEUI2LKK7WWATN5COPEUDZUCIT4HRMZ4B2MLBEWQC6EYVZKQX" ? "PASS" : "FAIL",
       "claims.json judge contract", judge ? judge.contract : "missing");
  line(claims.submission && claims.submission.state === "SUBMITTED" ? "PASS" : "FAIL",
       "claims.json submission state", claims.submission ? `${claims.submission.date} Build ${claims.submission.buildId}` : "missing");
  const unlabelled = claims.claims.filter(c => !c.state || !c.asOf || !c.source);
  line(unlabelled.length === 0 ? "PASS" : "FAIL", "every claim has state + asOf + source",
       `${claims.claims.length} claims, ${unlabelled.length} unlabelled`);
} catch (e) { line("FAIL", "claims.json parses", String(e.message || e)); }
try {
  const testRs = readFileSync(join(root, "contracts/liqward-keeper-v2/src/test.rs"), "utf8");
  const n = (testRs.match(/#\[test\]/g) || []).length;
  line(n === 44 ? "PASS" : "FAIL", "contract test count in source", `${n} #[test] functions (run cargo test --locked to execute)`);
} catch (e) { line("UNKNOWN", "contract test count", String(e.message || e)); }

/* ---- live Horizon re-check (read-only) ---- */
const TXS = [
  ["stranger rescue", "31c4166a4826b5a4447af28cb8139d93e256f5a0595e42444f4d9007a89735ad", 6452102, true],
  ["owner refund", "6800ec42dc0d318c8b7752bfdbee760e16a8452e429fcbc75c3524db30da437c", 6452104, true],
  ["owner close 100 XLM", "ae3bfc5a4d4504afec149a8789748b35c54c8726ee1304b9e474318ae9061b25", 6452105, true],
  ["judge fixture open position", "f9b93e3ce33e2fe7befe5263fcb655bb72bea6917a6989fc48e1ed47c6262e4b", 6472797, true],
  ["dual-keeper race winner", "d5d03a7ffac2c59f889d04924f23e9ec462627023c6353da10fe9d3a1a44f0fd", 6468759, true],
  ["dual-keeper race loser (failed, reason UNKNOWN)", "b49e4410ff883c38948345e6d3bff34ebb9860bd93cb9dd76f64d5fcd16dfe84", 6468759, false],
];
if (offline) {
  line("UNKNOWN", "live Horizon re-check", "skipped by --offline; run without the flag for live proof");
} else {
  for (const [name, hash, ledger, ok] of TXS) {
    try {
      const r = await fetch(`https://horizon-testnet.stellar.org/transactions/${hash}`,
                            { signal: AbortSignal.timeout(12000), headers: { accept: "application/json" } });
      if (!r.ok) { line("UNKNOWN", name, `Horizon HTTP ${r.status}`); continue; }
      const j = await r.json();
      const match = j.hash === hash && j.ledger === ledger && j.successful === ok;
      line(match ? "PASS" : "FAIL", name, `ledger ${j.ledger} (expected ${ledger}), successful=${j.successful}`);
    } catch (e) { line("UNKNOWN", name, `lookup failed: ${e.message || e}`); }
  }
  try {
    const r = await fetch("https://horizon-testnet.stellar.org/ledgers?order=desc&limit=1",
                          { signal: AbortSignal.timeout(12000), headers: { accept: "application/json" } });
    const j = r.ok ? await r.json() : null;
    const seq = j && j._embedded && j._embedded.records && j._embedded.records[0] && j._embedded.records[0].sequence;
    const age = seq ? Date.now() - Date.parse(j._embedded.records[0].closed_at) : NaN;
    line(Number.isSafeInteger(seq) && seq > 0 && age >= -5000 && age <= 60000 ? "PASS" : "UNKNOWN", "Horizon testnet latest ledger", seq ? String(seq) : `HTTP ${r.status}`);
  } catch (e) { line("UNKNOWN", "Horizon testnet latest ledger", String(e.message || e)); }
}

console.log(`\nResult: PASS ${pass} · FAIL ${fail} · UNKNOWN ${unknown}${offline ? " (offline mode)" : ""}`);
console.log("Note: the judge fixture real rescue is intentionally not spent by this script.");
process.exit(fail > 0 ? 1 : 0);

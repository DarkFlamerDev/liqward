# LiqWard — Limitations

As of 30 Dec 2026 · build 2026-12-31.1955-ist · team Gaurav, Akash · testnet only.
Same list as the website Limitations page (#/limitations). A failed lookup is UNKNOWN — missing is never a pass.

## Network — NOT BUILT (as of 30 Dec 2026)

Testnet only. No mainnet deployment exists; website mainnet mode is read-only with writes blocked in code.

Why: Mainnet money needs audit, multisig and a hosted keeper first.
What would change it: Mainnet deploy after external audit

## Position scope — LIMIT (as of 30 Dec 2026)

Contract-owned Blend position only. An external borrower's wallet position cannot be guarded.

Why: Blend requires the position owner's authorization for repay.
What would change it: A delegate model (like CAP-71 scoped delegation) — not built here

## Owner trust — TRUST LIMIT (as of 30 Dec 2026)

Single owner can pause, change config and withdraw reserve. No multisig, no timelock.

Why: Prototype trust model, stated not hidden.
What would change it: Multisig + timelock before any real funds

## Reserve — WARN (as of 30 Dec 2026)

Reserve must be prefunded or there is nothing to rescue with. Reserve floor is 0 in current config, so that guard is off (WARN).

Why: Rescue spends from the reserve; empty reserve rejects (error 6), no partial spend.
What would change it: Fund reserve + set a non-zero floor

## Caller requirement — LIMIT (as of 30 Dec 2026)

Caller needs a Blend USDC trustline or a non-zero bounty transfer fails the rescue. Caller also needs test XLM for fees.

Why: Bounty is paid in Blend USDC to the caller.
What would change it: Trustline check is in Test Lab step 4 before signing

## Oracle — WARN (as of 30 Dec 2026)

One Blend SEP-40 oracle only. No peg quorum, no two independent pre-observations (both WARN). Freshness guard is 1,800s, re-checked after repay.

Why: A fresh-but-wrong price is not detected.
What would change it: Second independent price source with agreement rule

## Keeper liveness — NOT BUILT (as of 30 Dec 2026)

No always-on hosted keeper and no alerts. Rescue is permissionless but needs somebody to call it.

Why: Nobody calling = no rescue, however healthy the contract is.
What would change it: Hosted keeper + alerting

## Coverage — NOT BUILT (as of 30 Dec 2026)

Single position shape (100 XLM / 30 USDC / 10 USDC reserve on the judge fixture). No multi-position support, no website position creation.

Why: Prototype scope.
What would change it: Multi-position registry + creation flow

## Guarantee — LIMIT (as of 30 Dec 2026)

No guarantee every liquidation is prevented. Price can fall again after a successful rescue; caps (100 / 500 USDC) bound total spend.

Why: Bounded spend is a safety choice, and it caps protection too.
What would change it: Larger reserve + higher caps trade safety for coverage

## Storage — NOT PROVEN (as of 29 Dec 2026)

SpendLog storage margin at full scale is documented (~1,040 bytes) but not proven at max scale.

Why: Estimate, not a max-scale proof.
What would change it: Max-scale storage test

## History — UNKNOWN (as of 30 Dec 2026)

Testnet history may disappear in a network reset. Historical FAILED transaction reasons are UNKNOWN and never relabelled as guard refusals.

Why: Testnet is resettable; failed-tx reasons were not recorded.
What would change it: Re-record on mainnet; capture failure reasons at submission

## Audit / badges — NOT CLAIMED (as of 30 Dec 2026)

No external security audit, no SEP-55 attestation, no SEP certification badge. SEP-40 use is real; that is all that is claimed.

Why: Reproducible-WASM record is not an attestation.
What would change it: External audit + SEP-55 attestation

## Uptime — BROWSER-LOCAL ONLY (as of 30 Dec 2026)

No server-side uptime monitor. Uptime history on the Honesty page is recorded in your browser only; before your first probe it is UNKNOWN.

Why: A static site cannot monitor itself server-side.
What would change it: External uptime monitor with public history

## Census — LIMIT (as of 28 Dec 2026)

Competitor census is a team GitHub screen at README level (28 Dec 2026), not an official list and not a code audit. Official counts are UNKNOWN. Direct rivals Aegis and Parachute exist — no first/unique claim.

Why: README wording can miss or misstate a project.
What would change it: Official list + source-code audit

## Simulation — SIMULATED (as of 30 Dec 2026)

Crash simulator, Predictive Radar and runway are simulated maths on a recorded $0.42 price, not a live oracle and not a forecast. Attack Lab is read-only simulation; healthy/stale refusals are unit/mock labelled where no live position exists.

Why: Slider price instead of oracle; no interest or fees modelled.
What would change it: Live oracle feed into the simulator, still labelled

## Lab tools — LIMIT (as of 30 Dec 2026)

XDR decoder is a basic summary (signatures counted, not verified). Signer check is StrKey shape only — quantum/post-quantum signer NOT BUILT. CAP-85 support NOT BUILT, checklist only. No bond product — reserve-coverage maths only.

Why: Small honest checks, not full inspectors or products.
What would change it: Full XDR inspector; CAP-85 implementation if applicable

## API / MCP — STATIC ONLY (as of 30 Dec 2026)

openapi.json and mcp.json are static manifests, labelled as such. No hosted check API and no live MCP server.

Why: Static site plus two same-origin proxy routes only.
What would change it: Hosted API / MCP server

## Not-built list (complete)

Mobile WalletConnect signing is unavailable. Phone wallets support public-address lookups only. Step 6 rescue signing requires the Varial (Freighter) desktop extension.

Mainnet deployment · always-on hosted keeper · alerts · multi-position support · external-borrower guarding · website position creation · external security audit · SEP-55 attestation · SEP badge · quantum signer · CAP-85 support · bond product · peg quorum · server-side uptime monitoring · hosted check API / live MCP server (static openapi.json + mcp.json manifests only).

Verify the positive claims: Proof page (#/proof), claims.json, or `node proof.mjs` from a repository checkout.

## Reading network results

The judge card, proof history and rescue demo use Testnet. Mainnet mode blocks writes. Its account and ledger reads are in Honesty & Lab. The judge allows up to five seconds of local clock lag. An oracle timestamp later than ledger close still prevents readiness. A timed-out read is unverified.

### Reserved Testnet demos

Test Lab offers three separate contract-owned Blend loans (addresses and deployment receipts in contracts/demo/testnet.json). A booking on a slot lasts 900 seconds of ledger time and is bound to the authenticated wallet. The address and activity remain public. Borrowed funds and the replenishment stay in the demo system. There is no guest bounty. A successful rescue consumes the booking. After at least 60 seconds, a new reservation on the same slot attempts to restore the previous net repayment by borrowing it into the vault. The transaction rolls back on a failed eligibility check. No background keeper is required.

The interface checks all three slots and limits bookings in the current tab. This is not a global identity quota. Separate tabs, direct contract calls or additional wallets can fill the pool. Unavailable liquidity, network rate limits, loan interest, stale prices, daily caps or a Testnet reset may prevent booking. Use the Dashboard simulator when unavailable. Keep a temporary wallet's tab open. A lost wallet cannot be recovered from a public address. These demo instances use a separate build, distinct from the public judge contract. The demo deployer is ephemeral, with no service holding its key. There is no independent audit.

# LiqWard — liquidation protection on Stellar

**Testnet prototype.** LiqWard owns a Blend lending position in a Soroban guardian contract. When the position becomes unhealthy, a permissionless caller can ask the guardian to repay the calculated amount from its reserve. The contract reads the Blend position and oracle itself, enforces the configured limits and checks the resulting health factor. It does not promise to prevent every liquidation.

## Judge quickstart (no wallet needed)

1. Open [LiqWard](https://liqward.vercel.app/), select **Rescue Proof**, and read the **latest v3 receipt**.
2. Use **Verify all 45 transactions live** to match the listed ledger numbers and success flags with Horizon's testnet records. Open the rescue and collateral-return transaction links independently.
3. Open **Dashboard** to try the simplified historical price/health-factor simulator, then **Keeper** to preview settings. These controls do not send transactions or change the live contract configuration. **Test Lab** can check public testnet balances; the optional browser-generated account and Friendbot action are testnet only.

### Current testnet receipt (26 Dec 2026)

| Item | Verified or recorded value |
|---|---|
| Guardian contract | [CDUNDKOJLWKJRLXHYIO6SUEFHFRILSXMZLBMTQDEF54HGC2HRSYUQV2W](https://stellar.expert/explorer/testnet/contract/CDUNDKOJLWKJRLXHYIO6SUEFHFRILSXMZLBMTQDEF54HGC2HRSYUQV2W) |
| Rescue | [ledger 6452102, transaction](https://horizon-testnet.stellar.org/transactions/31c4166a4826b5a4447af28cb8139d93e256f5a0595e42444f4d9007a89735ad) |
| Actual transfers | [Horizon effects](https://horizon-testnet.stellar.org/transactions/31c4166a4826b5a4447af28cb8139d93e256f5a0595e42444f4d9007a89735ad/effects?limit=100): 3.4033881 Blend test USDC to pool + 0.0340338 to separate caller = 3.4374219 total |
| Reserve | 10 → 6.5625781 test USDC (derived from the transfer amounts and initial reserve) |
| Health factor | 1.1969 → 1.3501, reported in the deployment record; transfer effects alone do not establish historical HF |
| Owner refund | [ledger 6452104, transaction](https://horizon-testnet.stellar.org/transactions/6800ec42dc0d318c8b7752bfdbee760e16a8452e429fcbc75c3524db30da437c), excess 3.4033820 USDC returned |
| Owner close | [ledger 6452105, effects](https://horizon-testnet.stellar.org/transactions/ae3bfc5a4d4504afec149a8789748b35c54c8726ee1304b9e474318ae9061b25/effects?limit=100), 100 XLM returned; current demonstrated position is closed/idle |
| Code and record | [V3 deployment record](https://github.com/DarkFlamerDev/liqward/blob/dc04aaf7781b5e4a8aa4be339eedbb36c3d727b7/contracts/DEPLOY_RECORD_V3.json), [contract source](https://github.com/DarkFlamerDev/liqward/tree/main/contracts/liqward-keeper-v2) |

The earlier assisted 34-USDC rescue and previous v2 / refund-fix contracts are **historical**. The Proof page labels them separately, including failed attempts whose exact causes are unknown. The Demo page leads with a 60s captioned walkthrough of the recorded v3 testnet proof (not a live trade); the earlier narrated video of the previous workflow is kept below it as history.

### Captured testnet proof

A captured snapshot of the public Horizon records for the v3 rescue, refund and close (transaction hashes, ledgers, success flags and effects, captured 2026-12-26T12:48:05Z) is saved at [`proof/v3-captured-2026-12-26.json`](proof/v3-captured-2026-12-26.json). This is captured evidence, not live proof — re-check the transactions on Horizon for the current record. Transfer effects alone are not an independent historical health-factor measurement.

## How to run from a clean checkout

The public live link is the no-setup judging path. The following local path was verified from a clean checkout in [GitHub Actions run 51948222598](https://github.com/DarkFlamerDev/liqward/actions/runs/51948222598) on 26 Dec 2026, using Node.js 24 and Vercel CLI 69.10.0: home HTML and MP4 header served successfully; both API validation checks passed; a live public Horizon testnet ledger (6452944) was retrieved. No faucet request, wallet signature, or deployment was made.

Requirements: Git, Node.js 24, npm, Linux/macOS shell with GNU-compatible `base64 -d` (Linux recommended). Internet access is needed for npm/CDN and public Stellar testnet queries. No private keys or team credentials required for the read-only demo.

```sh
git clone https://github.com/DarkFlamerDev/liqward.git
cd liqward
for f in assets/*.b64; do base64 -d "$f" > "${f%.b64}"; done
cat assets/liqward-demo.mp4.b64.part* | base64 -d > assets/liqward-demo.mp4
npx --yes vercel@69.10.0 dev --local --listen 127.0.0.1:3000
```

Open http://127.0.0.1:3000. This reproduces the asset preparation in `vercel.json` and uses Vercel's [unlinked local development mode](https://vercel.com/docs/cli/dev#local) for the two public Testnet API proxy routes. A bare static file server does not supply those routes.

### Contract tests

```sh
cd contracts/liqward-keeper-v2
cargo test --locked
```

Rust 2021, Soroban SDK 25.0.0 (see Cargo.toml). Independent GitHub Actions run 51948222598 returned **22/22 passed, 0 failed** using Rust/Cargo 1.100.1 (26 Dec 2026). A separate independent layout audit is not a substitute for contract tests or a reproducible match of deployed WASM. Build and deployment exercises should remain on Testnet only.

## Architecture and limits

- Static SPA plus read-only Horizon GET proxy and optional Friendbot testnet faucet; contract owns collateral and debt. A generic external borrower's Blend position cannot be repaid by this guardian without that borrower's authorization.
- Trigger/target, stale/future-price rejection, emergency policy, combined repay+bounty floor/caps, rolling 24-hour cap, strict post-repay target verification and owner exit are on-chain contract features.
- An external wallet actually triggered the v3 rescue, but LiqWard does **not** have an always-on hosted keeper. The browser's wallet connection is read-only; transaction signing / creating a new guarded position directly through the website is not implemented.
- No mainnet deployment, no real funds, no promises of security audit or liquidation prevention. Testnet history may disappear during future network resets. A failed live lookup is unavailable evidence, not a successful verification or necessarily a failed transaction.

## Build provenance

The project uses AI-assisted development and independent review. Attribution: built during Stellar Hacks: Full Orbit (Dec 2026) with AI-assisted development and independent review; third-party Stellar/Blend SDKs and dependencies remain under their own licences. No open-source licence is granted for this repository yet — all rights reserved by the team until a licence file is added. This document does not assert a world-first or an independent external audit.

# LiqWard — liquidation protection on Stellar

The Dashboard includes a **Predictive Radar** panel (SIMULATED): warning zone SAFE (HF ≥ 1.35) / WATCH (1.25–1.35) / DANGER (HF < 1.25), trigger price $0.439, distance to liquidation, and a time-to-liquidation estimate from a user-assumed daily fall rate. The slider price is not an oracle and the rate is the user's assumption, not a forecast.

**Testnet prototype — submitted to Stellar Hacks: Full Orbit, nothing on mainnet.** Live website: https://liqward-rkwok777s-projects.vercel.app — Demo video: https://youtu.be/v0SjBNnmHfo (3:40, English captions). The English-language live website serves the narrated screen recording (YouTube unlisted embed) with optional English captions. The video shows live site interaction and read-only rescue simulation; no rescue is submitted on camera. Actual signed testnet rescue, owner exit and dual-keeper race records are linked below.

**Testnet prototype.** LiqWard owns a Blend lending position in a Soroban guardian contract. When the position becomes unhealthy, a permissionless caller can ask the guardian to repay the calculated amount from its reserve. The contract reads the Blend position and oracle itself, enforces the configured limits and checks the resulting health factor. It does not promise to prevent every liquidation.

## How to test (no wallet needed)

1. Open [LiqWard](https://liqward.vercel.app/), select **How to test**, and follow the suggested two-minute no-wallet route. Refresh the live testnet judge position on Home; distinguish READY for the simulation source from a guaranteed real transaction.
2. Open **Dashboard**, drag the XLM price slider, optionally run a simulated rescue, and run the read-only Attack Lab. No funds move in those controls. The live RPC panel reads a separately closed historical contract.
3. On **Rescue Proof**, select **Verify all 58 transactions live** to compare the listed hashes, ledgers and success flags with Horizon. Inspect explorer transaction effects for actual transfers. The 27 Dec signed rescue, owner exit and dual-keeper race proof records are linked separately below.
4. Optional: **Test Lab** prepares a testnet wallet and exact Blend USDC trustline, then simulates the rescue before any wallet signature. The viewer need not sign, fund an account, or consume the judge fixture to review the demo.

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

The earlier assisted 34-USDC rescue and previous v2 / refund-fix contracts are **historical**. The Proof page labels them separately, including failed attempts whose exact causes are unknown. The [Demo page](https://liqward-rkwok777s-projects.vercel.app/#/video) shows one 3:40 narrated screen recording with toggleable subtitles, embedded from YouTube (unlisted, privacy-enhanced youtube-nocookie embed). The recording operates the website, checks the testnet account and exact Blend token, runs preflight and the simulator, verifies 58 transaction records and demonstrates Attack Lab. No rescue is submitted on camera. Historical media are not embedded on the current Demo page.

### Judge-ready live position — fixture v3 on the AGY-fix WASM (27 Dec 2026)

A fresh isolated demo position is open on testnet for anyone to rescue themselves: contract `CD6QHCPSEUI2LKK7WWATN5COPEUDZUCIT4HRMZ4B2MLBEWQC6EYVZKQX`, deployed from the AGY-fix WASM (49,915 bytes, SHA-256 `4665d51449cd22948d8e5893f8c1af7f293e2a308eb25411fc1e6d0a88cd5d1e`, cargo test 44/44), 100 XLM collateral / 30 USDC debt, HF 1.1969 at opening (ledger 6472797, below the 1.25 trigger), 10 USDC reserve prefunded, rolling 24h cap 500 USDC, reserve floor 0 in the current config (that guard is off), rescue simulation verified OK and **not** submitted — one real rescue remains for the first judge caller. Opening transactions: WASM upload `495e01ee597bd46e466ffb0dbd57af76d7f8b3f883f1b76442c7f3dee0ff0a4b` (ledger 6472793), create `e5c61258a292cb7eecb0014dfb3542994f8f9527a712bcf4f036b0be5bddb051` (6472794), set config `3b86554d04e129274643280fd16907bd301dff77b9e32c085eaf23156d4c04b7` (6472795), deposit reserve `a93904b4246dce1f1fbcb57b887d9a14838540b3d6fb871eb10f2419905a6147` (6472796), open position `f9b93e3ce33e2fe7befe5263fcb655bb72bea6917a6989fc48e1ed47c6262e4b` (6472797). Steps: fresh testnet wallet, Friendbot XLM, Blend USDC trustline (issuer `GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56` — required or the bounty transfer fails), then call `rescue(caller)`. No USDC purchase is needed; the reserve pays. Rescue is permissionless: the first included successful caller restores HF; the contract may reject another call during cooldown or when healthy. Wallet signing in the web app is allowlisted to exactly that one call on that one contract, testnet only. Proof: [`proof/judge-fixture-v3-2026-12-27.json`](proof/judge-fixture-v3-2026-12-27.json). The previous judge fixture `CAPONT3FALOEOOZRZJUUTBXOYGOE33BFDNXVLGOTNCZI5SLQVD2W472R` is **historical/superseded** (earlier WASM, untouched, not closed), as is `CCFV6D3S6GKBO6UUSKM54KOTF6VCKMDWGWQCP2AC23C2JFXEHAO5ZYZD`. The 58-transaction Proof timeline is historical (through the 27 Dec setup); the 27 Dec signed rescue, owner exit and dual-keeper race are recorded separately below, and fixture v3 above is separate again.

### Owner-exit surplus P0 — fixed and proven on-chain (27 Dec 2026)

An independent review found that `owner_repay` swept the whole vault balance above the internal reserve, so a pre-existing unsolicited surplus larger than the debt made both exact repayment and overpay revert, trapping collateral. The fix snapshots the vault before the call and sweeps only the incremental excess, leaving pre-existing surplus untouched (31/31 Cargo tests; independent 32/32 including a 9-case surplus × repay matrix). On-chain proof on two fresh testnet instances of the fixed WASM, both first-try success: exact repay with 40 USDC stranger surplus (debt 30 → 0, vault untouched, 100 XLM closed back) and 35 USDC overpay (net ~30, ~5 refunded, vault untouched, 100 XLM back). Proof: [`proof/owner-exit-surplus-proof-2026-12-27.json`](proof/owner-exit-surplus-proof-2026-12-27.json), independently verified 17/17 Horizon transactions.

### Honest comparison — direct rivals exist

The core idea is **not new** and we make no first, unique or novelty claim. Direct rivals in the same space include **Aegis** (contract-owned Blend position, prefunded reserve, permissionless keeper, on-chain oracle with internal tracking) and **Parachute** (CAP-71 scoped borrower rescue delegate, on-chain HF, keeper incentives, Horizon-verified rescues). LiqWard's narrower differences are its strict gates: post-repay full target or atomic rollback (no partial rescue below target), graduated emergency target, true rolling 24h combined spend cap, and minutes-level stale/future oracle rejection. The Emergency Exit and Dual-Keeper Race panels now link real proof runs on separate team positions. The optional signed-rescue web UI provides preflight and wallet review; the video demonstrates the read-only simulation, not a signed transaction on camera.

### Additional on-chain proof runs (27 Dec 2026)

The [recorded testnet proof pack](proof/proof-runs-2026-12-27.json) documents three separate positions running the fixed WASM. The judge fixture was left untouched. Recorded state values are distinct from transfer effects; verify the linked transactions independently.

| Run | Result and public receipts |
|---|---|
| Signed rescue by an independent caller | [SUCCESS, ledger 6468745](https://horizon-testnet.stellar.org/transactions/8d1840c36c827324c440d08ed897360bf44288291fe007f925f1b4cb26f01073); recorded HF 1.1970 → 1.3501, reserve 10 → 6.5625837 test USDC, caller bounty 0.0340338. |
| Owner emergency exit | [First repayment FAILED](https://horizon-testnet.stellar.org/transactions/01b8e72fb2a768025e4f5d1727e21b85d10babee107a7672d090d6dacb1e1e47); [retry SUCCESS, ledger 6468764](https://horizon-testnet.stellar.org/transactions/dc085ee4e350dd046825ea84795e2e18fdd489a252571eab1d923206a3295d30), debt 0; [close SUCCESS, ledger 6468765](https://horizon-testnet.stellar.org/transactions/4acd41c163e1fcf467dedf4cac7132f89ff7d62b7dd85aa5e65c40a194d929af), 100 XLM withdrawal requested, recorded collateral dust 0.0004617 XLM remains. |
| Dual-keeper race | Both included in ledger 6468759: [keeper 2 SUCCESS](https://horizon-testnet.stellar.org/transactions/d5d03a7ffac2c59f889d04924f23e9ec462627023c6353da10fe9d3a1a44f0fd), [keeper 1 FAILED](https://horizon-testnet.stellar.org/transactions/b49e4410ff883c38948345e6d3bff34ebb9860bd93cb9dd76f64d5fcd16dfe84); recorded HF 1.1970 → 1.3501, reserve 10 → 6.5625957, one bounty 0.0340337 test USDC to keeper 2, zero to keeper 1. |

The race confirms one winning rescue in that recorded test. It is not a guarantee that every future rescue succeeds.

### Captured testnet proof

A captured snapshot of the public Horizon records for the v3 rescue, refund and close (transaction hashes, ledgers, success flags and effects, captured 2026-12-26T12:48:05Z) is saved at [`proof/v3-captured-2026-12-26.json`](proof/v3-captured-2026-12-26.json). This is captured evidence, not live proof — re-check the transactions on Horizon for the current record. Transfer effects alone are not an independent historical health-factor measurement.

## How to run from a clean checkout

The public live link is the no-setup judging path. The following local path was verified from a clean checkout in [GitHub Actions run 51948222598](https://github.com/DarkFlamerDev/liqward/actions/runs/51948222598) on 26 Dec 2026, using Node.js 24 and Vercel CLI 69.10.0: home HTML and MP4 header served successfully; both API validation checks passed; a live public Horizon testnet ledger (6452944) was retrieved. No faucet request, wallet signature, or deployment was made.

Requirements: Git, Node.js 24, npm, Linux/macOS shell with GNU-compatible `base64 -d` (Linux recommended). Internet access is needed for npm/CDN and public Stellar testnet queries. No private keys or team credentials required for the read-only demo.

```sh
git clone https://github.com/DarkFlamerDev/liqward.git
cd liqward
base64 -d assets/liqward-demo-v6-poster.png.b64 > assets/liqward-demo-v6-poster.png
bash build.sh
npx --yes vercel@69.10.0 dev --local --listen 127.0.0.1:3000
```

Open http://127.0.0.1:3000. The build script copies `index.html` into `public/`; the demo video embeds from YouTube (unlisted), so no MP4 is served from the site. This uses Vercel's [unlinked local development mode](https://vercel.com/docs/cli/dev#local) for the two public Testnet API proxy routes. A bare static file server does not supply those routes.

### Contract tests

```sh
cd contracts/liqward-keeper-v2
cargo test --locked
```

The original V3 build used Rust 1.101.0 and Soroban SDK 25.3.2 resolved in Cargo.lock. Original v3 tests: **22/22 passed**; owner-exit surplus fix source: **31/31 passed** (independent run 32/32, historical); current AGY-fix source: **44/44 passed**. The diagnostic demonstrates that an incorrectly configured reserve index can mask debt; it is not a safety guarantee. Current testnet V3 bindings were independently [checked against the constructor, live storage and reserve records](https://github.com/DarkFlamerDev/liqward/actions/runs/51974015216). Validate these bindings before opening any new demo position. Build and deployment exercises should remain on Testnet only.

### Reproduce the deployed V3 WASM

[Independent build proof](proof/v3-reproducible-build-2026-12-26.json) includes exact source commit, public upload transaction, artifact and live instance hash. From the pinned original source, run:

```sh
git checkout dc04aaf7781b5e4a8aa4be339eedbb36c3d727b7
cd contracts/liqward-keeper-v2
rustup toolchain install 1.101.0 --profile minimal
rustup target add wasm32v1-none --toolchain 1.101.0
export RUSTFLAGS="--remap-path-prefix=$HOME/.cargo=/home/hatch/.cargo"
cargo +1.101.0 build --locked --release --target wasm32v1-none
sha256sum target/wasm32v1-none/release/liqward_keeper.wasm
```

Expected exact hash: `f9768e4c2bd0df24522186d23a580858083d83d27f34390a4a4b27fe5de4653f` (49,415 bytes). The normal compiler path remap reproduces the original dependency path metadata; no bytecode edits. [Run 51967546563](https://github.com/DarkFlamerDev/liqward/actions/runs/51967546563) verified whole-WASM equality with the successful Horizon upload and current contract instance at ledger 6454995. This is not a SEP-55 attestation or an external security audit.

## Architecture and limits

- Static SPA plus read-only Horizon GET proxy and optional Friendbot testnet faucet; contract owns collateral and debt. A generic external borrower's Blend position cannot be repaid by this guardian without that borrower's authorization.
- Trigger/target, stale/future-price rejection, emergency policy, combined repay+bounty floor/caps, rolling 24-hour cap, strict post-repay target verification and owner exit are on-chain contract features.
- An external wallet actually triggered the v3 rescue, but LiqWard does **not** have an always-on hosted keeper. Signing is wallet-extension only — this site has no secret-key entry field and never asks for one. Creating a new guarded position directly through the website is not implemented.
- No mainnet deployment, no real funds, no promises of security audit or liquidation prevention. Testnet history may disappear during future network resets. A failed live lookup is unavailable evidence, not a successful verification or necessarily a failed transaction.

- SpendLog storage limit (documented, not proven at full scale): the 60-second cooldown bounds the rolling-cap log to 1,440 live entries, whose measured Vec XDR is 63,372 bytes (61.89 KiB; an earlier ~50.6 KiB estimate was wrong). The measured full synthetic instance (1,440 log entries plus all other instance data) is 64,488 bytes (~64,496 with envelope) against the 65,536-byte testnet contract-data-entry cap — a margin of only ~1,040 bytes (2,164 bytes is the vector-only gap, not the whole-instance margin). A full max-scale deployed proof does not exist yet, so this is a documented limitation — not an absolute zero-bug guarantee.

## Build provenance

Current judge fixture v3 (`CD6QHCPSEUI2LKK7WWATN5COPEUDZUCIT4HRMZ4B2MLBEWQC6EYVZKQX`) runs the AGY-fix WASM (49,915 bytes, SHA-256 `4665d514…cd5d1e`, cargo test 44/44). The previous judge fixture v2 (`CAPONT3FALOEOOZRZJUUTBXOYGOE33BFDNXVLGOTNCZI5SLQVD2W472R`, 49,620 bytes, SHA-256 `3fb50df2…68016`) is historical/superseded and untouched; the closed v3 proof contract ran the earlier reproducible WASM (`f9768e4c…`, 49,415 bytes). Each is labelled separately everywhere; none is mainnet. Final hackathon submission was made on 28 Dec 2026 (DoraHacks Build 57198, https://dorahacks.io/build/57198), team Gaurav and Akash.

## Licence

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 Leon / DarkFlamerDev.

## Network modes

Testnet is the default and the only write path (instant in-browser wallet generation plus Friendbot funding in the Test Lab). The website header also offers **Mainnet READ-ONLY**: ledger and account reads only, with signing, submitting and Friendbot funding blocked in code while that mode is selected. There is no mainnet deployment and no real funds anywhere in this project.

## Machine-readable proof pack

- [`claims.json`](claims.json) — every claim with state (ON-CHAIN / BUILT / SIMULATED / NOT BUILT / UNKNOWN), as-of date and source; also served at `/claims.json` on the live site.
- [`llms.txt`](llms.txt) — short summary with honest limits. [`AGENTS.md`](AGENTS.md) — reviewer walkthrough.
- [`openapi.json`](openapi.json) — static description of the two real same-origin proxy routes (not a hosted product API).
- [`mcp.json`](mcp.json) — static manifest only, explicitly not a live MCP server.
- Honesty & Lab page (`#/honesty`): real/mocked/not-built/limitations in one table, evidence matrix, named-rule PASS/WARN/FAIL, diagnostic codes 1–17, census and rival comparison with number + source + date, live source-health probes, exact-issuer lookalike check, XDR decoder, signer/CAP-85/bond honest checks, A/B context compare and offline report download.

## Verify in one command

```sh
node proof.mjs            # re-check key transactions against Horizon testnet (read-only)
node proof.mjs --offline  # local files and claims only
npm run verify:all        # same as node proof.mjs
curl -s https://liqward-rkwok777s-projects.vercel.app/claims.json
```

A failed lookup is UNKNOWN/unavailable evidence, never a pass. The judge fixture real rescue is intentionally not spent by these checks.

### Custom test XLM in Test Lab

Step 2 can use a separate temporary Testnet keypair to send a reviewed amount from a Friendbot-funded account. The source stays in memory for this tab. Existing destinations use a native payment and new ones use createAccount. No connected wallet signature is requested for this path. If confirmation is missing, check the transaction before retrying. This is separate from the wallet-signed rescue.

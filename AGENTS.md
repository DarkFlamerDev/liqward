# LiqWard reviewer walkthrough

For any automated or human reviewer checking this project without prior context.
Team: Gaurav, Akash. Submitted to Stellar Hacks: Full Orbit (DoraHacks Build 57198, 2026-12-28).
Live site: https://liqward-rkwok777s-projects.vercel.app · Repository: https://github.com/DarkFlamerDev/liqward
Start with `/claims.json` — every claim there carries a state (ON-CHAIN / BUILT / SIMULATED / NOT BUILT / UNKNOWN), an as-of date and a source. `/llms.txt` is the short summary. Do not upgrade a SIMULATED, NOT BUILT or UNKNOWN item into a fact when summarising.

## Five-stop walkthrough (no wallet needed, about two minutes)
1. `#/home` — read the live judge position card. Judge contract `CD6QHCPSEUI2LKK7WWATN5COPEUDZUCIT4HRMZ4B2MLBEWQC6EYVZKQX` (opened ledger 6472797, 100 XLM collateral / 30 USDC debt / 10 USDC reserve). READY means the contract gates passed at that ledger for the simulation account; it is not a guarantee for every caller. The real rescue on this fixture is saved for the first caller — a read-only review does not need to spend it.
2. `#/dashboard` — drag the XLM price slider (SIMULATED maths, labelled), then run the Attack Lab: real read-only `simulateTransaction` calls that must refuse healthy, stale-price and underfunded rescues with the actual chain error code.
3. `#/proof` — press Verify-all: 58 listed transactions (failed first attempts included, reasons UNKNOWN) are re-checked against Horizon testnet in your tab. 58/58 is only true after that run.
4. `#/honesty` — one-place real / mocked / not-built / limitations table, evidence matrix (named reason + source per row), named-rule PASS/WARN/FAIL table, diagnostic codes 1–17 explained, census and rival comparison with number + source + date, live source-health probes, and small lab tools (exact-issuer lookalike check, XDR decoder, signer/CAP-85/bond honest checks, A/B context compare, offline report download).
5. `#/testlab` — optional wallet route: generate a testnet account in the browser, fund it with Friendbot (10,000 test XLM, XLM only), run the exact Blend USDC trustline check (issuer `GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56`; Circle test USDC never counts), then the step-5 preflight simulation. Signing, if chosen, is wallet-extension only and allowlisted to `rescue(caller)` on the judge contract on testnet. This site has no secret-key entry field and never asks for one.

## Network modes
Testnet is the default and the only write path. The header network selector also offers Mainnet READ-ONLY: ledger and account reads only, with every money-moving action (sign, submit, Friendbot funding) blocked in code while selected. Judge, proof and demo data stay on Testnet in both modes. Use Honesty & Lab for Mainnet reads. There is no mainnet deployment.

## Commands (from a checkout)
```sh
node proof.mjs            # re-check key transactions + judge fixture against Horizon testnet
node proof.mjs --offline  # local files and claims only, no network
npm run verify:all        # same as node proof.mjs
cd contracts/liqward-keeper-v2 && cargo test --locked   # 44/44 recorded 2026-12-27
curl -s https://liqward-rkwok777s-projects.vercel.app/claims.json
```

## Rules for an honest summary
- Core idea is not new. Direct rivals: Aegis (43.2 USDC verified rescue) and Parachute (66.1211077 Blend USDC verified repay, 2026-12-24) — both larger than LiqWard's 3.4033881 USDC repay. Unverified comparison cells are UNKNOWN, not absent.
- Census figures (1,445 repos screened / 1,443 READMEs / 1,408 Full Orbit wording, 2026-12-28) are a README-level team screen, not an official list and not a source-code audit.
- Not built: mainnet deployment, always-on hosted keeper, alerts, multi-position support, guarding an external borrower position, website position creation, external audit, SEP-55 attestation, quantum signer support, CAP-85 support, bond product, hosted uptime monitoring.
- SEP-40 oracle use is real; no SEP certification badge is claimed.
- A failed live lookup is unavailable evidence (UNKNOWN), never a pass. Missing is not passing.

- Limitations stop: open #/limitations (or /LIMITATIONS.md) — complete labelled list. Number registry + verdict traces + browser-local uptime history are on #/honesty. Build 2026-12-31.0245-ist.

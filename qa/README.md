# LiqWard independent rescue accounting QA

This suite is a **read-only reference model**, not a deployed contract or a keeper. It accepts an internally consistent, supplied snapshot of Blend position shares, accrued reserve rates, per-asset collateral/liability factors and oracle values. No keys, signing, requests, external dependencies, or transactions. The suite does not prove live oracle freshness or LiqWard's deployed WASM. Verify actual pool state and the exact contract source separately.

Run with Node 22+:

```sh
node --test qa/rescue-reference.test.mjs
```

## Why it matters

With illustrative XLM 100, price 0.42, debt 30, cFactor 0.90, lFactor 0.95 and rates 1, exact HF is 1.1969999. Ignoring the liability factor produces 1.26; at trigger 1.25 the simplified calculation misses the rescue. At these illustrative rates, an exact 3.4 debt-share reduction reaches target 1.35; reducing by one raw unit less misses it. A dRate of 1.05 reduces HF to 1.1399999. These are **synthetic** fixtures, not current testnet positions or a claim about another deployed contract.

The mixed-decimal aggregate fixture is independently checked against the official Blend test's expected values: effective collateral 262.7985925, effective liability 185.2368828, raw collateral 350.3984567, raw liability 148.0895062 (oracle 7 decimals).

## Source references

Pinned Blend v2 source revision 0bf9b74d22affa230554c0422d29936011c61e75:
- [health factor](https://github.com/blend-capital/blend-contracts-v2/blob/0bf9b74d22affa230554c0422d29936011c61e75/pool/src/pool/health_factor.rs)
- [reserve conversion and accrual](https://github.com/blend-capital/blend-contracts-v2/blob/0bf9b74d22affa230554c0422d29936011c61e75/pool/src/pool/reserve.rs)
- [fixture defaults](https://github.com/blend-capital/blend-contracts-v2/blob/0bf9b74d22affa230554c0422d29936011c61e75/pool/src/testutils.rs)
- [public position/reserve read entrypoints](https://github.com/blend-capital/blend-contracts-v2/blob/0bf9b74d22affa230554c0422d29936011c61e75/pool/src/contract.rs)

## Integration gate

- Read current public pool reserve and position state (same ledger context), asset decimals, exact issuer/SAC identities, and fresh oracle values before computation. This model consumes that snapshot; it does not fetch or authenticate it.
- Calculate bTokens and dTokens in integer raw units. Validate nonnegative balances and positive rates, reject stale/future/nonpositive prices in a configured freshness bound. The reference accepts decimal scales 0–18.
- The search routine returns *minimum reduction of debt shares*, not exact underlying repayment amount. Convert using the pool's current rates and actual Repay path; account for rounding and actual balance delta. No claim that the quote is sufficient until after an independent real pool state reread.
- Before a real rescue: require policy trigger and current budget, cap, reserve and cooldown. When owner authorizes best-effort mode, show target miss explicitly and prove health improves. Otherwise fail closed; no reward for failed/healthy/no-op rescue.
- After it: independently re-read actual debt/collateral, check oracle-age restrictions and target/improvement, exact reserve delta, expiry, cap, keeper fee and owner-controlled withdrawal. In the same transaction, use the contract's verified postcondition or roll back.
- Negative tests for the actual contract: unauthorized setter/withdrawal, stale/future oracle, healthy/no debt, exhausted cap, double reward/duplicate call, rounding near threshold, partial repayment, owner exit while paused, malformed inputs. This suite checks mathematical data and is not a substitute for those integration tests.
- Ship full public Rust source, Cargo.lock, build commands, deployed Wasm hash provenance, real transaction hashes and explicit testnet-only limitations. No copied competitor implementation; only public protocol behavior and documented public numeric test fixture are used here.

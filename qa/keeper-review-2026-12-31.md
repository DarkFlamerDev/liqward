# LiqWard Keeper · internal review, 31 December 2026

Reviewed contract source blob `fc3611928661f5fbd87d230c6bc898e3152f2f45` and the local test suite in `contracts/liqward-keeper-v2`. The [Rust job](https://github.com/DarkFlamerDev/liqward/actions/runs/53015553264/job/164155729543) ran the locked suite with 44 passing tests. The review covers implementation checks and simulated contract dependencies. Independent certification and verification of deployed bytecode remain outside this review.

## Release boundary

The workflow pins a different source blob for original V3, `6b4afe66e115b6a7222f40c064f32193afa29995`. The working tree includes changes to reserve-index validation, health-factor conversion, spend accounting and owner refunds. Treat the 44 tests as evidence for the working source only. Before a new deployment, reproduce the WASM from the release commit, match the deployed hash and check the configured pool, asset indexes and oracle against that deployment. The judge fixture was left unchanged.

## Checks and operational limits

| Area | Result |
|---|---|
| Authorization | Owner operations require the owner signature and stored identity check. Rotation requires the incoming keeper's signature. Rescue is permissionless and requires caller authorization. |
| Asset identity | Constructor checks both pool reserve identities and indexes. The model tracks XLM collateral and USDC debt. Other positions need separate validation. |
| Price and repayment | The code rejects stale or future prices and checks post-repayment health. Tests include future prices, incomplete restoration and exact repayment. |
| Budget | Reserve, rolling 24-hour spending and per-rescue repayment limits gate the payment. The emergency path can spend the reserve floor. Tests cover bounty clamping and repeated rescue. |
| Exit | Tests cover paused owner exit, debt checks, partial repayment and surplus handling. |

## UI and network verification

Both simulators stop below HF 1.0. This is a conservative preview rule. Actual eligibility requires a fresh contract simulation. No rescue was submitted.

A disposable Stellar Testnet account used the website's quote selection, minimum-output calculation and transaction builder with 0.5% slippage. Horizon confirmed both operations via Circle test USDC. The test used the SDK rather than a wallet extension.

| Testnet ledger | Input | Received | Fee in XLM |
|---|---|---|---|
| [6543468](https://horizon-testnet.stellar.org/transactions/df29f1e5bb729948254d7ecd5f5b46ad037294c74255de54286ba8017c8ba5a2/operations) | 1 XLM | 0.1988580 Blend USDC | 0.0000200 including trustline setup |
| [6543469](https://horizon-testnet.stellar.org/transactions/0dcf26801cf1b743b6a22e63a624aafc886f5249e0f49bbc23be7c7f2c570d0e/operations) | 0.1988580 Blend USDC | 11.5024565 XLM | 0.0000100 |

The unusual return was present in the Testnet receipts. These trades do not establish mainnet pricing.

# AGY contract fix loop — 2026-12-27 21:21 IST (Noah order)
Baseline cargo test 31/31. Har fix ke baad test; fail par AGY ko dikhakar dobara fix.
1. P1 hf u32 truncation -> clamp [0,u32::MAX] (clamp_hf, final review ke baad lower bound bhi). Test dust_debt_large_collateral_clamps_hf_to_u32_max + clamp_hf_bounds. 32/32.
2. P1 constructor index verify -> pool get_reserve dono asset+index match, usdc==xlm/equal index reject. Pehle test 34 pass 1 fail (purana diagnostic), AGY ne use should_panic me badla. 35/35.
3. P1 SpendLog -> footprint naapa ~36B/entry x1440 = ~50.6KiB, cooldown bound document, format change NAHI (exact trailing-24h barkarar, Dot chetaavni), exact +86400 boundary test. Instance byte limit UNKNOWN. 35/35.
4. P2 mul_div_ceil/pow10/mul_div_floor checked fail-closed. 5 naye test. 40/40.
5. P2 rolling_spent checked_add + subtraction cap guard + bounty_room overflow-safe. 2 boundary test. 42/42.
Final longest-thinking AGY review: SAFE TO BUILD NEW WASM, koi naya P0/P1 nahi, checked-clean intact. LOW mila (negative coll_base wrap) + asset check + net_spent+bounty checked -> AGY fix, test mazboot. 44/44.
ROOT khud diff line-by-line padha, confirm.
WASM release wasm32v1-none: 49,915 bytes (purana 49,620), SHA256 4665d51449cd22948d8e5893f8c1af7f293e2a308eb25411fc1e6d0a88cd5d1e. Deploy NAHI, fixture NAHI khola, push NAHI.
AGY calls is loop me 8 safal (quota count 1->9). Original backup original/ me.
UNKNOWN: Soroban instance-entry byte limit vs 1440 entries; asal Blend pool par constructor get_reserve vyavhaar (testnet proof par verify hoga); Blend partial-pull.

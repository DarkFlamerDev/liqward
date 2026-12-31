use super::*;
use soroban_sdk::{testutils::{Address as _, Ledger as _}, token, Address, Env, Map, Vec};

/// Blend pool mock with REAL repayment accounting (Dot P0 edge):
/// - SupplyCollateral (2): pulls tokens spender -> pool, tracks collateral.
/// - WithdrawCollateral (3): pool -> `to`, capped at tracked collateral.
/// - Borrow (4): pool -> `to`, debt += amount.
/// - Repay (5): pulls full amount spender -> pool, applies only up to
///   outstanding debt, and REFUNDS the excess to the submit `to` address
///   (Blend V2 semantics). Debt is tracked in underlying units; there is
///   deliberately NO set_debt shortcut — tests must repay for real.
#[contract]
pub struct MockOracle;
#[contractimpl]
impl MockOracle {
    pub fn __constructor(e: Env, xlm: Address, usdc: Address) {
        e.storage().instance().set(&symbol_short!("xlm"), &xlm);
        e.storage().instance().set(&symbol_short!("usdc"), &usdc);
    }
    pub fn decimals(_e: Env) -> u32 { 7 }
    pub fn set_price(e: Env, asset: Address, price: i128, ts: u64) {
        let mut m: Map<Address, (i128, u64)> = e.storage().instance().get(&symbol_short!("prices")).unwrap_or(Map::new(&e));
        m.set(asset, (price, ts));
        e.storage().instance().set(&symbol_short!("prices"), &m);
    }
    pub fn lastprice(e: Env, asset: OracleAsset) -> Option<PriceData> {
        let addr = match asset { OracleAsset::Stellar(a) => a, OracleAsset::Other(_) => return None };
        let m: Map<Address, (i128, u64)> = e.storage().instance().get(&symbol_short!("prices")).unwrap_or(Map::new(&e));
        if let Some((p, ts)) = m.get(addr.clone()) {
            return Some(PriceData { price: p, timestamp: ts });
        }
        let xlm: Address = e.storage().instance().get(&symbol_short!("xlm")).unwrap();
        let price = if addr == xlm { 4_200_000 } else { 10_000_000 }; // $0.42 / $1.00, 7 dec
        Some(PriceData { price, timestamp: e.ledger().timestamp() })
    }
}

#[contract]
pub struct MockPool;
#[contractimpl]
impl MockPool {
    pub fn __constructor(e: Env, oracle: Address, xlm: Address, usdc: Address) {
        e.storage().instance().set(&symbol_short!("oracle"), &oracle);
        e.storage().instance().set(&symbol_short!("xlm"), &xlm);
        e.storage().instance().set(&symbol_short!("usdc"), &usdc);
    }
    pub fn get_config(e: Env) -> PoolConfig {
        PoolConfig { oracle: e.storage().instance().get(&symbol_short!("oracle")).unwrap(),
            min_collateral: 0, bstop_rate: 1_000_000, status: 0, max_positions: 8 }
    }
    pub fn get_reserve(e: Env, asset: Address) -> Reserve {
        let xlm: Address = e.storage().instance().get(&symbol_short!("xlm")).unwrap();
        let (index, c, l) = if asset == xlm { (0u32, 9_000_000u32, 9_000_000u32) } else { (3u32, 9_500_000u32, 9_500_000u32) };
        Reserve { asset, scalar: 10_000_000,
            config: ReserveConfig { index, decimals: 7, c_factor: c, l_factor: l,
                util: 5_000_000, max_util: 9_500_000, r_base: 5000, r_one: 300_000,
                r_two: 1_000_000, r_three: 10_000_000, reactivity: 20,
                supply_cap: i128::MAX, enabled: true },
            data: ReserveData { d_rate: 1_000_000_000_000, b_rate: 1_000_000_000_000,
                ir_mod: 100_000_000, b_supply: 0, d_supply: 0, backstop_credit: 0,
                last_time: e.ledger().timestamp() } }
    }
    pub fn submit(e: Env, from: Address, spender: Address, to: Address, requests: Vec<BlendRequest>) -> Positions {
        spender.require_auth();
        if from != spender {
            from.require_auth();
        }
        let mut debt: i128 = e.storage().instance().get(&symbol_short!("debt")).unwrap_or(0);
        let mut coll: i128 = e.storage().instance().get(&symbol_short!("coll")).unwrap_or(0);
        for r in requests.iter() {
            match r.request_type {
                2 => {
                    token::Client::new(&e, &r.address).transfer(&spender, &e.current_contract_address(), &r.amount);
                    coll += r.amount;
                }
                3 => {
                    let out = if r.amount > coll { coll } else { r.amount };
                    if out > 0 {
                        token::Client::new(&e, &r.address).transfer(&e.current_contract_address(), &to, &out);
                    }
                    coll -= out;
                }
                4 => {
                    token::Client::new(&e, &r.address).transfer(&e.current_contract_address(), &to, &r.amount);
                    debt += r.amount;
                }
                5 => {
                    token::Client::new(&e, &r.address).transfer(&spender, &e.current_contract_address(), &r.amount);
                    let applied = if r.amount > debt { debt } else { r.amount };
                    debt -= applied;
                    let refund = r.amount - applied;
                    if refund > 0 {
                        token::Client::new(&e, &r.address).transfer(&e.current_contract_address(), &to, &refund);
                    }
                }
                _ => panic!("unknown request type"),
            }
        }
        e.storage().instance().set(&symbol_short!("debt"), &debt);
        e.storage().instance().set(&symbol_short!("coll"), &coll);
        Self::get_positions(e, from)
    }
    pub fn get_positions(e: Env, _address: Address) -> Positions {
        let debt: i128 = e.storage().instance().get(&symbol_short!("debt")).unwrap_or(0);
        let coll: i128 = e.storage().instance().get(&symbol_short!("coll")).unwrap_or(0);
        let mut liabilities = Map::new(&e);
        if debt > 0 { liabilities.set(3u32, debt); } // USDC reserve index 3
        let mut collateral = Map::new(&e);
        if coll > 0 { collateral.set(0u32, coll); }
        Positions { liabilities, collateral, supply: Map::new(&e) }
    }
}

fn setup() -> (Env, Address, Address, Address, Address, Address, Address, Address) {
    let e = Env::default();
    e.mock_all_auths();
    let keeper = Address::generate(&e);
    let owner = Address::generate(&e);
    e.ledger().set_timestamp(1_800_000_000);
    let usdc_admin = Address::generate(&e);
    let usdc = e.register_stellar_asset_contract_v2(usdc_admin.clone()).address();
    let xlm_admin = Address::generate(&e);
    let xlm = e.register_stellar_asset_contract_v2(xlm_admin.clone()).address();
    let oracle = e.register(MockOracle, (xlm.clone(), usdc.clone()));
    let pool = e.register(MockPool, (oracle.clone(), xlm.clone(), usdc.clone()));
    token::StellarAssetClient::new(&e, &usdc).mint(&owner, &1_000_0000000);
    token::StellarAssetClient::new(&e, &xlm).mint(&owner, &1_000_0000000);
    token::StellarAssetClient::new(&e, &usdc).mint(&pool, &10_000_0000000);
    token::StellarAssetClient::new(&e, &xlm).mint(&pool, &10_000_0000000);
    let vault = e.register(LiqWardKeeper, (owner.clone(), keeper.clone(), pool.clone(), usdc.clone(), xlm.clone(), 3u32, 0u32));
    let client = LiqWardKeeperClient::new(&e, &vault);
    client.set_config(&owner, &12500, &13500, &100_0000000, &60, &11500, &14500, &0, &100, &1_000000, &1800, &500_0000000);
    (e, vault, keeper, owner, usdc, xlm, pool, oracle)
}

#[test]
fn deposit_withdraw_reserve() {
    let (e, vault, _k, owner, _u, _x, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    assert_eq!(c.deposit_reserve(&owner, &50_0000000), 50_0000000);
    assert_eq!(c.withdraw_reserve(&owner, &20_0000000), 30_0000000);
    assert_eq!(c.get_reserve(), 30_0000000);
}

#[test]
fn config_bounds_enforced() {
    let (e, vault, _k, owner, _u, _x, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    assert!(c.try_set_config(&owner, &13500, &12500, &100, &60, &11500, &14500, &0, &100, &1_000000, &1800, &500_0000000).is_err());
    assert!(c.try_set_config(&owner, &10000, &13500, &100, &60, &11500, &14500, &0, &100, &1_000000, &1800, &500_0000000).is_err());
    // emergency trigger must be below trigger
    assert!(c.try_set_config(&owner, &12500, &13500, &100, &60, &13000, &14500, &0, &100, &1_000000, &1800, &500_0000000).is_err());
    // bounty bps cap 500
    assert!(c.try_set_config(&owner, &12500, &13500, &100, &60, &11500, &14500, &0, &501, &1_000000, &1800, &500_0000000).is_err());
}

#[test]
fn rescue_happy_path_and_guards() {
    let (e, vault, keeper, owner, usdc, _x, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.deposit_reserve(&owner, &50_0000000);
    // 100 XLM @ $0.42, borrow 30 USDC -> contract HF must read 1.1969/1.1970
    c.open_position(&owner, &100_0000000, &30_0000000);
    let info = c.hf_info();
    assert!(info.hf_scaled >= 11969 && info.hf_scaled <= 11970, "hf {}", info.hf_scaled);
    assert_eq!(info.debt_underlying, 30_0000000);
    // permissionless: a stranger triggers, contract computes exact repay
    let stranger = Address::generate(&e);
    let before = token::Client::new(&e, &usdc).balance(&stranger);
    let new_reserve = c.rescue(&stranger);
    // repay ~3.4034 + bounty 1% capped 0.1 -> reserve 50 - ~3.437
    assert!(new_reserve < 47_0000000 && new_reserve > 46_0000000, "reserve {}", new_reserve);
    let bounty = token::Client::new(&e, &usdc).balance(&stranger) - before;
    assert!(bounty > 0 && bounty <= 1_000000, "bounty {}", bounty);
    // post HF at/above target 1.35
    assert!(c.hf_info().hf_scaled >= 13500);
    let _ = keeper;
}

#[test]
fn healthy_position_rescue_rejected() {
    let (e, vault, _k, owner, _u, _x, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.deposit_reserve(&owner, &50_0000000);
    c.open_position(&owner, &100_0000000, &20_0000000); // HF ~1.795
    assert!(c.hf_info().hf_scaled >= 12500);
    assert!(c.try_rescue(&owner).is_err());
    assert_eq!(c.get_reserve(), 50_0000000);
}

#[test]
fn emergency_band_restores_higher_target() {
    let (e, vault, _k, owner, _u, _x, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.deposit_reserve(&owner, &50_0000000);
    c.open_position(&owner, &100_0000000, &35_0000000); // HF ~1.026 < 1.15
    assert!(c.hf_info().hf_scaled < 11500);
    c.rescue(&owner);
    assert!(c.hf_info().hf_scaled >= 14500, "hf {}", c.hf_info().hf_scaled);
}

#[test]
fn open_position_supplies_collateral() {
    let (e, vault, _k, owner, _u, _x, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.open_position(&owner, &100_0000000, &30_0000000);
}

#[test]
fn negative_auth_without_mock_all() {
    // No mock_all_auths: unauthorized calls must fail auth.
    let e = Env::default();
    let keeper = Address::generate(&e);
    let owner = Address::generate(&e);
    let stranger = Address::generate(&e);
    let usdc = e.register_stellar_asset_contract_v2(Address::generate(&e)).address();
    let xlm = e.register_stellar_asset_contract_v2(Address::generate(&e)).address();
    let oracle = e.register(MockOracle, (xlm.clone(), usdc.clone()));
    let pool = e.register(MockPool, (oracle.clone(), xlm.clone(), usdc.clone()));
    let vault = e.register(LiqWardKeeper, (owner.clone(), keeper.clone(), pool.clone(), usdc.clone(), xlm.clone(), 3u32, 0u32));
    let c = LiqWardKeeperClient::new(&e, &vault);
    // constructor bound owner/keeper atomically at creation; no initialize exists
    assert_eq!(c.get_owner(), Some(owner.clone()));
    assert_eq!(c.get_keeper(), keeper);
    // withdraw requires owner auth -> fails
    assert!(c.try_withdraw_reserve(&stranger, &1).is_err());
    let _ = owner;
}

#[test]
fn wrong_keeper_and_owner_mismatch_rejected() {
    let (e, vault, _keeper, owner, _u, _x, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    let stranger = Address::generate(&e);
    c.deposit_reserve(&owner, &50_0000000);
    // no debt yet -> rescue rejects even though permissionless
    assert!(c.try_rescue(&stranger).is_err());
    assert!(c.try_set_config(&stranger, &12500, &13500, &100, &60, &11500, &14500, &0, &100, &1_000000, &1800, &500_0000000).is_err());
    assert!(c.try_deposit_reserve(&stranger, &10).is_err());
    assert!(c.try_withdraw_reserve(&stranger, &10).is_err());
    assert!(c.try_rotate_keeper(&stranger, &stranger).is_err());
    assert!(c.try_set_paused(&stranger, &true).is_err());
}

#[test]
fn constructor_binds_owner_and_keeper_atomically() {
    let (e, vault, keeper, owner, _usdc, _xlm, _pool, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    assert_eq!(c.get_owner(), Some(owner.clone()));
    assert_eq!(c.get_keeper(), keeper);
}

#[test]
fn owner_repay_then_close_exit_path() {
    let (e, vault, _keeper, owner, usdc, xlm, _pool, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.open_position(&owner, &100_0000000, &30_0000000);
    // stranger cannot repay on owner's behalf
    let stranger = Address::generate(&e);
    assert!(c.try_owner_repay(&stranger, &30_0000000).is_err());
    // owner repays EXACT full debt from own wallet (reserve untouched)
    let usdc_before = token::Client::new(&e, &usdc).balance(&owner);
    assert_eq!(c.owner_repay(&owner, &30_0000000), 30_0000000);
    assert_eq!(token::Client::new(&e, &usdc).balance(&owner), usdc_before - 30_0000000);
    assert_eq!(c.get_reserve(), 0);
    assert_eq!(token::Client::new(&e, &usdc).balance(&vault), 0);
    // debt zero via real repayment accounting -> collateral exit works
    let xlm_before = token::Client::new(&e, &xlm).balance(&owner);
    c.close_position(&owner, &100_0000000);
    assert_eq!(token::Client::new(&e, &xlm).balance(&owner), xlm_before + 100_0000000);
}

#[test]
fn cooldown_minimum_and_enforced() {
    let (e, vault, keeper, owner, _u, _x, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    assert!(c.try_set_config(&owner, &12500, &13500, &100_0000000, &0, &11500, &14500, &0, &100, &1_000000, &1800, &500_0000000).is_err());
    assert!(c.try_set_config(&owner, &12500, &13500, &100_0000000, &59, &11500, &14500, &0, &100, &1_000000, &1800, &500_0000000).is_err());
    c.deposit_reserve(&owner, &50_0000000);
    c.open_position(&owner, &100_0000000, &30_0000000);
    c.rescue(&keeper);
    // immediate second rescue: cooldown (and HF now healthy)
    assert!(c.try_rescue(&keeper).is_err());
}

#[test]
fn stale_price_rescue_rejected() {
    let (e, vault, _k, owner, _u, xlm, _p, oracle) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.deposit_reserve(&owner, &50_0000000);
    c.open_position(&owner, &100_0000000, &30_0000000);
    // XLM price stamped 2h ago, max age 1800s -> rescue must reject
    MockOracleClient::new(&e, &oracle).set_price(&xlm, &4_200_000, &(1_800_000_000u64 - 7200));
    assert!(c.try_rescue(&owner).is_err());
    assert_eq!(c.get_reserve(), 50_0000000);
    // fresh price again -> rescue works
    MockOracleClient::new(&e, &oracle).set_price(&xlm, &4_200_000, &1_800_000_000u64);
    c.rescue(&owner);
    assert!(c.hf_info().hf_scaled >= 13500);
}

#[test]
fn pause_and_keeper_rotation() {
    let (e, vault, keeper, owner, _u, _x, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.deposit_reserve(&owner, &50_0000000);
    c.open_position(&owner, &100_0000000, &30_0000000);
    c.set_paused(&owner, &true);
    assert!(c.is_paused());
    assert!(c.try_rescue(&keeper).is_err());
    c.set_paused(&owner, &false);
    let new_keeper = Address::generate(&e);
    c.rotate_keeper(&owner, &new_keeper);
    assert_eq!(c.get_keeper(), new_keeper);
    // permissionless: old keeper can still trigger verified rescue
    c.rescue(&keeper);
    assert!(c.hf_info().hf_scaled >= 13500);
}

#[test]
fn close_position_only_when_debt_zero() {
    use soroban_sdk::{testutils::Events as _, TryFromVal};
    let (e, vault, _keeper, owner, _u, xlm, _pool, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.open_position(&owner, &100_0000000, &30_0000000);
    // debt outstanding -> close must fail
    assert!(c.try_close_position(&owner, &50_0000000).is_err());
    // repay exact debt for real, then close works
    assert_eq!(c.owner_repay(&owner, &30_0000000), 30_0000000);
    let before = token::Client::new(&e, &xlm).balance(&owner);
    c.close_position(&owner, &50_0000000);
    assert_eq!(token::Client::new(&e, &xlm).balance(&owner), before + 50_0000000);
    MockOracleClient::new(&e,&_o).set_price(&xlm,&0,&1_800_000_000u64);
    assert_eq!(c.hf_info().hf_scaled,u32::MAX);
    assert_eq!(c.try_rescue(&_keeper),Err(Ok(Error::NoDebt)));
    c.close_position(&owner,&200_0000000);
    let (_,_,amount)=e.events().all().last().unwrap();
    assert_eq!(i128::try_from_val(&e,&amount).unwrap(),50_0000000);
}


#[test]
fn owner_repay_overpay_refund_goes_to_owner() {
    // Dot P0 edge: debt 30, owner pays 35 -> pool refunds 5 excess.
    // Refund must land with OWNER, not strand in vault outside reserve.
    let (e, vault, _keeper, owner, usdc, xlm, _pool, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.deposit_reserve(&owner, &10_0000000);
    c.open_position(&owner, &100_0000000, &30_0000000);
    let owner_before = token::Client::new(&e, &usdc).balance(&owner);
    // net spent = 30 exactly, refund 5 back to owner
    assert_eq!(c.owner_repay(&owner, &35_0000000), 30_0000000);
    assert_eq!(token::Client::new(&e, &usdc).balance(&owner), owner_before - 30_0000000);
    // reserve accounting and vault balance agree: only the 10 reserve sits there
    assert_eq!(c.get_reserve(), 10_0000000);
    assert_eq!(token::Client::new(&e, &usdc).balance(&vault), 10_0000000);
    // debt zero -> exit works
    let xlm_before = token::Client::new(&e, &xlm).balance(&owner);
    c.close_position(&owner, &100_0000000);
    assert_eq!(token::Client::new(&e, &xlm).balance(&owner), xlm_before + 100_0000000);
}

#[test]
fn rescue_spends_only_exact_needed() {
    for (reserve, cap) in [(30_0000000, 100_0000000), (50_0000000, 30_0000000)] {
        let (e,v,caller,owner,_,xlm,_,oracle)=setup();
        let c=LiqWardKeeperClient::new(&e,&v);
        c.set_config(&owner,&12500,&13500,&cap,&60,&11500,&14500,&0,&0,&0,&1800,&500_0000000);
        c.open_position(&owner,&100_0000000,&30_0000000);
        c.deposit_reserve(&owner,&reserve);
        MockOracleClient::new(&e,&oracle).set_price(&xlm,&1,&1_800_000_000u64);
        assert_eq!(c.rescue(&caller),reserve-30_0000000);
        assert_eq!(c.hf_info().debt_underlying,0);
    }
    // Contract computes repay itself: reserve falls by needed+bounty,
    // never by an arbitrary keeper-supplied amount.
    let (e, vault, keeper, owner, usdc, _xlm, _pool, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.deposit_reserve(&owner, &50_0000000);
    c.open_position(&owner, &100_0000000, &30_0000000);
    let new_reserve = c.rescue(&keeper);
    assert_eq!(token::Client::new(&e, &usdc).balance(&vault), new_reserve);
    assert!(new_reserve > 46_0000000 && new_reserve < 47_0000000);
}

#[test]
fn zero_debt_owner_repay_rejected_funds_untouched() {
    let (e, vault, keeper, owner, usdc, _xlm, _pool, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.deposit_reserve(&owner, &10_0000000);
    // no position / zero debt: owner_repay must reject before taking funds
    let owner_before = token::Client::new(&e, &usdc).balance(&owner);
    assert!(c.try_owner_repay(&owner, &5_0000000).is_err());
    assert_eq!(token::Client::new(&e, &usdc).balance(&owner), owner_before);
    assert_eq!(token::Client::new(&e, &usdc).balance(&vault), 10_0000000);
    // rescue on zero debt also rejects, reserve untouched
    assert!(c.try_rescue(&keeper).is_err());
    assert_eq!(c.get_reserve(), 10_0000000);
    // after exact full repay, a second owner_repay (now zero debt) rejects
    c.open_position(&owner, &100_0000000, &30_0000000);
    assert_eq!(c.owner_repay(&owner, &30_0000000), 30_0000000);
    let owner_after = token::Client::new(&e, &usdc).balance(&owner);
    assert!(c.try_owner_repay(&owner, &1_0000000).is_err());
    assert_eq!(token::Client::new(&e, &usdc).balance(&owner), owner_after);
}

// ---- Dot P0 regression tests (2026-12-26) ----

#[test]
fn bounty_cannot_breach_reserve_floor() {
    // Reserve 10, floor 6.58: spendable 3.42, needed ~3.403, so the
    // bounty must shrink to <=0.017 and reserve must stay >= floor.
    // Before the fix bounty was outside the floor check and reserve
    // fell to ~6.563, below the floor.
    let (e, vault, _k, owner, usdc, _x, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.set_config(&owner, &12500, &13500, &100_0000000, &60, &11500, &14500, &6_5800000, &100, &1_000000, &1800, &500_0000000);
    c.deposit_reserve(&owner, &10_0000000);
    c.open_position(&owner, &100_0000000, &30_0000000);
    let stranger = Address::generate(&e);
    let new_reserve = c.rescue(&stranger);
    assert!(new_reserve >= 6_5800000, "reserve {} below floor", new_reserve);
    let bounty = token::Client::new(&e, &usdc).balance(&stranger);
    assert!(bounty >= 0 && bounty <= 170000, "bounty {} not clamped", bounty);
    assert!(c.hf_info().hf_scaled >= 13500);
}

#[test]
fn bounty_cannot_breach_daily_cap() {
    // Daily cap 3.42: repay ~3.403 fits, full bounty ~0.034 would
    // breach; combined repay+bounty must stay <= cap.
    let (e, vault, _k, owner, usdc, _x, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.set_config(&owner, &12500, &13500, &100_0000000, &60, &11500, &14500, &0, &100, &1_000000, &1800, &3_4200000);
    c.deposit_reserve(&owner, &10_0000000);
    c.open_position(&owner, &100_0000000, &30_0000000);
    let stranger = Address::generate(&e);
    let new_reserve = c.rescue(&stranger);
    let combined = 10_0000000 - new_reserve;
    assert!(combined <= 3_4200000, "combined {} over cap", combined);
    assert_eq!(c.rolling_spent_24h(), combined);
    let bounty = token::Client::new(&e, &usdc).balance(&stranger);
    assert!(bounty <= 170000, "bounty {} not clamped", bounty);
}

#[test]
fn rolling_24h_expires_per_entry_not_bucket() {
    // Spend at T and T+12h; at T+24h+1s only the first entry expires.
    // An anchored bucket would reset BOTH to zero.
    let (e, vault, _k, owner, _u, xlm, _p, oracle) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.deposit_reserve(&owner, &50_0000000);
    c.open_position(&owner, &100_0000000, &30_0000000);
    let r1 = c.rescue(&owner);
    let spend1 = 50_0000000 - r1;
    assert_eq!(c.rolling_spent_24h(), spend1);
    // 12h later, price drop makes HF unhealthy again -> second rescue.
    e.ledger().set_timestamp(1_800_000_000 + 43_200);
    MockOracleClient::new(&e, &oracle).set_price(&xlm, &3_800_000, &(1_800_000_000u64 + 43_200));
    assert!(c.hf_info().hf_scaled < 12500, "hf {}", c.hf_info().hf_scaled);
    let r2 = c.rescue(&owner);
    let spend2 = r1 - r2;
    assert_eq!(c.rolling_spent_24h(), spend1 + spend2);
    // Just before first entry expires: both still count.
    e.ledger().set_timestamp(1_800_000_000 + 86_399);
    assert_eq!(c.rolling_spent_24h(), spend1 + spend2);
    // At exact boundary (entry_ts + 86_400): first entry expired (ts+86_400 > now is false).
    e.ledger().set_timestamp(1_800_000_000 + 86_400);
    assert_eq!(c.rolling_spent_24h(), spend2);
    // After first entry's own 24h: only second remains (rolling).
    e.ledger().set_timestamp(1_800_000_000 + 86_401);
    assert_eq!(c.rolling_spent_24h(), spend2);
    // After second entry expires too: zero.
    e.ledger().set_timestamp(1_800_000_000 + 43_200 + 86_401);
    assert_eq!(c.rolling_spent_24h(), 0);
}

#[test]
fn future_price_rescue_rejected() {
    let (e, vault, _k, owner, _u, xlm, _p, oracle) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.deposit_reserve(&owner, &50_0000000);
    c.open_position(&owner, &100_0000000, &30_0000000);
    // Price stamped 1 second in the future must reject.
    MockOracleClient::new(&e, &oracle).set_price(&xlm, &4_200_000, &(1_800_000_000u64 + 1));
    assert!(c.try_rescue(&owner).is_err());
    assert_eq!(c.get_reserve(), 50_0000000);
    // Exactly now is fresh -> rescue works.
    MockOracleClient::new(&e, &oracle).set_price(&xlm, &4_200_000, &1_800_000_000u64);
    c.rescue(&owner);
    assert!(c.hf_info().hf_scaled >= 13500);
}

#[test]
fn capped_partial_rescue_rejected_below_target() {
    // max_repay 1 USDC < needed ~3.403: rescue must reject outright,
    // reserve and debt untouched. Before the fix it succeeded with a
    // partial repay below target.
    let (e, vault, _k, owner, _u, _x, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.set_config(&owner, &12500, &13500, &1_0000000, &60, &11500, &14500, &0, &100, &1_000000, &1800, &500_0000000);
    c.deposit_reserve(&owner, &50_0000000);
    c.open_position(&owner, &100_0000000, &30_0000000);
    assert!(c.try_rescue(&owner).is_err());
    assert_eq!(c.get_reserve(), 50_0000000);
    assert_eq!(c.hf_info().debt_underlying, 30_0000000);
    // Reserve too small for full needed also rejects, no partial spend.
    let (e2, vault2, _k2, owner2, _u2, _x2, _p2, _o2) = setup();
    let c2 = LiqWardKeeperClient::new(&e2, &vault2);
    c2.deposit_reserve(&owner2, &2_0000000);
    c2.open_position(&owner2, &100_0000000, &30_0000000);
    assert!(c2.try_rescue(&owner2).is_err());
    assert_eq!(c2.get_reserve(), 2_0000000);
    assert_eq!(c2.hf_info().debt_underlying, 30_0000000);
}


// Independent negative-path regression cases; test-only, no deployed code changes.
#[test]
fn wrong_asset_balance_does_not_fund_blend_reserve() {
    let (e, vault, _k, owner, usdc, _x, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e,&vault);
    let fake_admin=Address::generate(&e);
    let fake=e.register_stellar_asset_contract_v2(fake_admin).address();
    token::StellarAssetClient::new(&e,&fake).mint(&owner,&50_0000000);
    let sink=Address::generate(&e);
    let correct=token::Client::new(&e,&usdc);
    let bal=correct.balance(&owner);
    correct.transfer(&owner,&sink,&bal);
    assert_eq!(correct.balance(&owner),0);
    assert!(c.try_deposit_reserve(&owner,&10_0000000).is_err());
    assert_eq!(c.get_reserve(),0);
    token::Client::new(&e,&fake).transfer(&owner,&vault,&10_0000000);
    assert_eq!(token::Client::new(&e,&fake).balance(&vault),10_0000000);
    assert_eq!(correct.balance(&vault),0);
    assert_eq!(c.get_reserve(),0);
}

#[test]
fn duplicate_rescue_has_no_second_bounty_or_debit_even_after_cooldown() {
    let (e,vault,_k,owner,usdc,_x,_p,_o)=setup();
    let c=LiqWardKeeperClient::new(&e,&vault);
    c.deposit_reserve(&owner,&50_0000000);
    c.open_position(&owner,&100_0000000,&30_0000000);
    let caller=Address::generate(&e);
    c.rescue(&caller);
    let tok=token::Client::new(&e,&usdc);
    let r=c.get_reserve();
    let debt=c.hf_info().debt_underlying;
    let b=tok.balance(&caller);
    let spend=c.rolling_spent_24h();
    assert!(c.try_rescue(&caller).is_err());
    e.ledger().set_timestamp(1_800_000_061);
    assert!(c.try_rescue(&caller).is_err());
    assert_eq!(c.get_reserve(),r);
    assert_eq!(c.hf_info().debt_underlying,debt);
    assert_eq!(tok.balance(&caller),b);
    assert_eq!(tok.balance(&vault),r);
    assert_eq!(c.rolling_spent_24h(),spend);
}

#[test]
fn owner_can_exit_when_paused_and_stranger_cannot_close() {
    let (e,vault,_k,owner,usdc,xlm,_p,_o)=setup();
    let c=LiqWardKeeperClient::new(&e,&vault);
    c.deposit_reserve(&owner,&10_0000000);
    c.open_position(&owner,&100_0000000,&30_0000000);
    c.set_paused(&owner,&true);
    assert!(c.is_paused());
    assert_eq!(c.owner_repay(&owner,&30_0000000),30_0000000);
    let stranger=Address::generate(&e);
    let before=token::Client::new(&e,&xlm).balance(&owner);
    assert!(c.try_close_position(&stranger,&100_0000000).is_err());
    assert_eq!(token::Client::new(&e,&xlm).balance(&stranger),0);
    c.close_position(&owner,&100_0000000);
    assert_eq!(token::Client::new(&e,&xlm).balance(&owner),before+100_0000000);
    assert_eq!(c.get_reserve(),10_0000000);
    assert_eq!(token::Client::new(&e,&usdc).balance(&vault),10_0000000);
}

#[test]
fn rolling_budget_smaller_than_required_repay_reverts_all_effects() {
    let (e,vault,_k,owner,usdc,_x,_p,_o)=setup();
    let c=LiqWardKeeperClient::new(&e,&vault);
    c.set_config(&owner,&12500,&13500,&100_0000000,&60,&11500,&14500,&0,&100,&1_000000,&1800,&1_0000000);
    c.deposit_reserve(&owner,&10_0000000);
    c.open_position(&owner,&100_0000000,&30_0000000);
    let caller=Address::generate(&e);
    let tok=token::Client::new(&e,&usdc);
    assert!(c.try_rescue(&caller).is_err());
    assert_eq!(c.hf_info().debt_underlying,30_0000000);
    assert_eq!(c.get_reserve(),10_0000000);
    assert_eq!(tok.balance(&vault),10_0000000);
    assert_eq!(tok.balance(&caller),0);
    assert_eq!(c.rolling_spent_24h(),0);
}

#[test]
fn usdc_future_timestamp_independently_rejects() {
    let (e,vault,_k,owner,usdc,_x,_p,oracle)=setup();
    let c=LiqWardKeeperClient::new(&e,&vault);
    c.deposit_reserve(&owner,&10_0000000);
    c.open_position(&owner,&100_0000000,&30_0000000);
    MockOracleClient::new(&e,&oracle).set_price(&usdc,&10_000_000,&1_800_000_001u64);
    let caller=Address::generate(&e);
    assert!(c.try_rescue(&caller).is_err());
    assert_eq!(c.get_reserve(),10_0000000);
    assert_eq!(c.hf_info().debt_underlying,30_0000000);
    assert_eq!(token::Client::new(&e,&usdc).balance(&caller),0);
    assert_eq!(c.rolling_spent_24h(),0);
}

// Constructor reserve-index verification closes the old deployment-configuration
// limitation: registering with a wrong USDC index (99) is now rejected at
// construction time, so a debt-masking vault can no longer be created.
#[test]
#[should_panic]
fn diagnostic_wrong_reserve_index_masks_debt() {
    let (e,_vault,keeper,owner,usdc,xlm,pool,_oracle)=setup();
    let _bad=e.register(LiqWardKeeper,(owner.clone(),keeper,pool.clone(),usdc.clone(),xlm,99u32,0u32));
}

// Owner-exit P0 (Dot, 2026-12-27): an unsolicited exact-token surplus in
// the vault larger than the debt must not block owner_repay. The old sweep
// sent the whole balance above recorded reserve to the owner, making
// net_spent negative and reverting valid repay AND overpay, so debt stayed
// and close_position was blocked. Fix: snapshot before transfer, preserve
// pre-existing surplus, sweep only the incremental excess.
fn surplus_setup() -> (Env, Address, Address, Address, Address, Address) {
    let (e, vault, _k, owner, usdc, xlm, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.deposit_reserve(&owner, &10_0000000); // reserve 10
    c.open_position(&owner, &100_0000000, &30_0000000); // debt 30
    // Unsolicited surplus: a stranger sends 40 USDC straight to the vault,
    // outside reserve accounting. Vault balance 50, recorded reserve 10.
    let stranger = Address::generate(&e);
    token::StellarAssetClient::new(&e, &usdc).mint(&stranger, &40_0000000);
    token::Client::new(&e, &usdc).transfer(&stranger, &vault, &40_0000000);
    assert_eq!(token::Client::new(&e, &usdc).balance(&vault), 50_0000000);
    assert_eq!(c.get_reserve(), 10_0000000);
    (e, vault, owner, usdc, xlm, stranger)
}

#[test]
fn owner_repay_exact_with_surplus_above_debt_then_close() {
    let (e, vault, owner, usdc, xlm, _s) = surplus_setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    let tok = token::Client::new(&e, &usdc);
    let owner_before = tok.balance(&owner);
    // Exact repayment of the full 30 debt must succeed despite surplus 40.
    assert_eq!(c.owner_repay(&owner, &30_0000000), 30_0000000);
    assert_eq!(c.hf_info().debt_underlying, 0);
    assert_eq!(owner_before - tok.balance(&owner), 30_0000000);
    // Surplus untouched: vault still holds reserve 10 + surplus 40.
    assert_eq!(tok.balance(&vault), 50_0000000);
    assert_eq!(c.get_reserve(), 10_0000000);
    // Close is unblocked and returns the full collateral.
    let xlm_before = token::Client::new(&e, &xlm).balance(&owner);
    c.close_position(&owner, &100_0000000);
    assert_eq!(token::Client::new(&e, &xlm).balance(&owner) - xlm_before, 100_0000000);
}

#[test]
fn owner_repay_overpay_with_surplus_above_debt_refunds_excess() {
    let (e, vault, owner, usdc, _x, _s) = surplus_setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    let tok = token::Client::new(&e, &usdc);
    let owner_before = tok.balance(&owner);
    // Overpay 35 against debt 30: pool refunds 5 to owner, net spent 30.
    assert_eq!(c.owner_repay(&owner, &35_0000000), 30_0000000);
    assert_eq!(c.hf_info().debt_underlying, 0);
    assert_eq!(owner_before - tok.balance(&owner), 30_0000000);
    // Surplus untouched, reserve accounting unchanged.
    assert_eq!(tok.balance(&vault), 50_0000000);
    assert_eq!(c.get_reserve(), 10_0000000);
}

#[test]
fn owner_repay_partial_with_surplus_above_debt() {
    let (e, vault, owner, usdc, _x, _s) = surplus_setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    let tok = token::Client::new(&e, &usdc);
    let owner_before = tok.balance(&owner);
    assert_eq!(c.owner_repay(&owner, &10_0000000), 10_0000000);
    assert_eq!(c.hf_info().debt_underlying, 20_0000000);
    assert_eq!(owner_before - tok.balance(&owner), 10_0000000);
    assert_eq!(tok.balance(&vault), 50_0000000);
    assert_eq!(c.get_reserve(), 10_0000000);
}

#[test]
fn dust_debt_large_collateral_clamps_hf_to_u32_max() {
    let (e, vault, _k, owner, _u, _x, _p, _o) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.deposit_reserve(&owner, &50_0000000);
    // 1000 XLM @ $0.42 (c_factor 0.9) vs 1 stroop USDC debt (l_factor 0.95):
    // coll_base = 378_0000000, liab_base = 2, true hf_scaled = 18_900_000_000_000 > u32::MAX.
    c.open_position(&owner, &1_000_0000000, &1);
    let info = c.hf_info();
    assert_eq!(info.debt_underlying, 1);
    assert_eq!(info.hf_scaled, u32::MAX);
    assert!(c.try_rescue(&owner).is_err());
    assert_eq!(c.get_reserve(), 50_0000000);
}

#[test]
#[should_panic]
fn constructor_rejects_wrong_usdc_reserve_index() {
    let (e, _vault, keeper, owner, usdc, xlm, pool, _oracle) = setup();
    let _bad = e.register(LiqWardKeeper, (owner, keeper, pool, usdc, xlm, 7u32, 0u32));
}

#[test]
#[should_panic]
fn constructor_rejects_wrong_xlm_reserve_index() {
    let (e, _vault, keeper, owner, usdc, xlm, pool, _oracle) = setup();
    let _bad = e.register(LiqWardKeeper, (owner, keeper, pool, usdc, xlm, 3u32, 7u32));
}

#[test]
fn constructor_accepts_matching_reserve_indexes() {
    let (e, vault, _keeper, owner, _usdc, _xlm, _pool, _oracle) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.open_position(&owner, &100_0000000, &30_0000000);
    let info = c.hf_info();
    assert_eq!(info.debt_underlying, 30_0000000);
    assert!(info.hf_scaled >= 11969 && info.hf_scaled <= 11970, "hf {}", info.hf_scaled);
}

#[test]
fn mul_div_ceil_exact_cases() {
    assert_eq!(mul_div_ceil(0, 10, 3), 0);
    assert_eq!(mul_div_ceil(10, 0, 3), 0);
    assert_eq!(mul_div_ceil(6, 5, 3), 10); // no remainder
    assert_eq!(mul_div_ceil(7, 5, 3), 12); // remainder: 35 / 3 = 11 r 2 -> 12
    assert_eq!(mul_div_ceil(1, 1, 10), 1);
    assert_eq!(mul_div_ceil(i128::MAX, 1, 1), i128::MAX);
    assert_eq!(mul_div_ceil(i128::MAX - 1, 1, 2), (i128::MAX - 1) / 2);
    assert_eq!(mul_div_ceil(i128::MAX, 1, 2), (i128::MAX / 2) + 1);
}

#[test]
fn clamp_hf_bounds() {
    assert_eq!(clamp_hf(i128::MIN), 0);
    assert_eq!(clamp_hf(-1), 0);
    assert_eq!(clamp_hf(0), 0);
    assert_eq!(clamp_hf(12_500), 12_500);
    assert_eq!(clamp_hf(u32::MAX as i128), u32::MAX);
    assert_eq!(clamp_hf(u32::MAX as i128 + 1), u32::MAX);
    assert_eq!(clamp_hf(i128::MAX), u32::MAX);
}

#[test]
#[should_panic]
fn constructor_rejects_same_usdc_and_xlm() {
    let (e, _vault, keeper, owner, usdc, _xlm, pool, _oracle) = setup();
    let _bad = e.register(LiqWardKeeper, (owner, keeper, pool, usdc.clone(), usdc, 3u32, 0u32));
}

#[test]
#[should_panic(expected = "divisor must be positive")]
fn mul_div_ceil_zero_divisor_panics() {
    mul_div_ceil(10, 5, 0);
}

#[test]
#[should_panic(expected = "divisor must be positive")]
fn mul_div_floor_zero_divisor_panics() {
    mul_div_floor(10, 5, 0);
}

#[test]
fn pow10_valid_exponents() {
    assert_eq!(pow10(0), 1);
    assert_eq!(pow10(7), 10_000_000);
    assert_eq!(pow10(38), 100_000_000_000_000_000_000_000_000_000_000_000_000i128);
}

#[test]
#[should_panic(expected = "pow10 exponent overflow")]
fn pow10_overflow_panics() {
    pow10(39);
}

#[test]
fn rolling_spend_at_exact_daily_cap_blocks_further_rescue() {
    let (e, vault, _k, owner, _u, xlm, _p, oracle) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    // daily_cap 3.42: rescue 1 spends repay ~3.403 + clamped bounty = exactly 3.42.
    c.set_config(&owner, &12500, &13500, &100_0000000, &60, &11500, &14500, &0, &100, &1_000000, &1800, &3_4200000);
    c.deposit_reserve(&owner, &50_0000000);
    c.open_position(&owner, &100_0000000, &30_0000000);
    let caller = Address::generate(&e);
    let r1 = c.rescue(&caller);
    assert_eq!(c.rolling_spent_24h(), 3_4200000);
    // Advance past cooldown and drop XLM price so HF is unhealthy again.
    e.ledger().set_timestamp(1_800_000_000 + 61);
    MockOracleClient::new(&e, &oracle).set_price(&xlm, &3_800_000, &(1_800_000_000u64 + 61));
    assert!(c.hf_info().hf_scaled < 12500, "hf {}", c.hf_info().hf_scaled);
    let debt_before = c.hf_info().debt_underlying;
    // rolling == daily_cap -> rescue must fail closed with DailyCapExceeded.
    assert!(c.try_rescue(&caller).is_err());
    assert_eq!(c.get_reserve(), r1);
    assert_eq!(c.hf_info().debt_underlying, debt_before);
    assert_eq!(c.rolling_spent_24h(), 3_4200000);
}

#[test]
fn rolling_spend_just_under_daily_cap_clamps_bounty() {
    let (e, vault, _k, owner, usdc, xlm, _p, oracle) = setup();
    let c = LiqWardKeeperClient::new(&e, &vault);
    c.deposit_reserve(&owner, &50_0000000);
    c.open_position(&owner, &100_0000000, &30_0000000);
    let r1 = c.rescue(&owner);
    let spend1 = 50_0000000 - r1;
    assert_eq!(c.rolling_spent_24h(), spend1);
    // Advance past cooldown and drop XLM price so HF is unhealthy again.
    // Needed repay at $0.38 is ~2.5325 USDC; full 1% bounty would be ~0.0253.
    e.ledger().set_timestamp(1_800_000_000 + 61);
    MockOracleClient::new(&e, &oracle).set_price(&xlm, &3_800_000, &(1_800_000_000u64 + 61));
    assert!(c.hf_info().hf_scaled < 12500, "hf {}", c.hf_info().hf_scaled);
    let daily_cap = spend1 + 2_5400000;
    c.set_config(&owner, &12500, &13500, &100_0000000, &60, &11500, &14500, &0, &100, &1_000000, &1800, &daily_cap);
    let caller = Address::generate(&e);
    let before = token::Client::new(&e, &usdc).balance(&caller);
    let r2 = c.rescue(&caller);
    let combined = 50_0000000 - r2;
    assert!(combined <= daily_cap, "combined {} over cap {}", combined, daily_cap);
    assert_eq!(c.rolling_spent_24h(), combined);
    let bounty = token::Client::new(&e, &usdc).balance(&caller) - before;
    assert!(bounty >= 0 && bounty <= 100000, "bounty {} not clamped", bounty);
    assert!(c.hf_info().hf_scaled >= 13500);
}

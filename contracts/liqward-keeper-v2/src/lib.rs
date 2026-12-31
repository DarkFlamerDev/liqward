//! LiqWard Keeper Vault — Soroban contract (Stellar testnet first).
//!
//! DESIGN (verified against blend-contracts-v2 pool/src/contract.rs):
//! Blend V2 `submit`/`submit_with_allowance` do `spender.require_auth()`
//! and, when `from != spender`, also `from.require_auth()`. So a vault
//! CANNOT autonomously repay a position owned by an external G-account —
//! the borrower would have to sign every rescue. Therefore LiqWard uses
//! a CONTRACT-OWNED position: this contract is the Blend position owner
//! (`from == spender == this contract`), the user is the vault owner who
//! funds collateral + reserve and receives borrowed tokens. Rescue is
//! then genuinely autonomous: the authorized keeper triggers it and the
//! contract repays from the pre-funded reserve. One vault instance per
//! user (single owner enforced).
//!
//! v2 (Top-4 upgrade, Noah approved 2026-12-26): the contract itself
//! recomputes HF on-chain from the real Blend position (get_positions
//! shares x b_rate/d_rate), real reserve c_factor/l_factor, and fresh
//! SEP-40 oracle prices (stale/missing price = rescue rejected). The
//! keeper supplies NO number: rescue(caller) is permissionless, the
//! contract calculates the repay to the band target (exact minimum
//! plus a documented +0.1% rounding buffer), verifies post-repay HF
//! in the same transaction (atomic rollback if the target is missed
//! — a capped/partial rescue never succeeds below target), pays the
//! caller a small bounded bounty, and enforces graduated bands,
//! reserve floor, per-rescue cap, true rolling trailing-24h cap and
//! cooldown. Floor and daily cap bind the COMBINED repay+bounty.
//! Scope: XLM collateral + USDC debt only.
#![no_std]
use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contracterror, contractimpl, contracttype, panic_with_error, symbol_short, token,
    vec, Address, Env, IntoVal, Map, Symbol, Vec,
};

/// HF scale: 10_000 = 1.0000
pub const HF_SCALE: u32 = 10_000;
const DAY_LEDGERS: u32 = 17_280;
/// Minimum rescue cooldown: keeper reserve ek saans me khaali na kar sake.
pub const MIN_COOLDOWN_SECS: u64 = 60;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Unauthorized = 3,
    InvalidAmount = 4,
    InvalidConfig = 5,
    InsufficientReserve = 6,
    HfAboveTrigger = 7,
    CooldownActive = 8,
    NoDebt = 9,
    OwnerMismatch = 10,
    CapExceeded = 11,
    Paused = 12,
    DebtOutstanding = 13,
    StalePrice = 14,
    PriceMissing = 15,
    HfNotRestored = 16,
    DailyCapExceeded = 17,
}

#[contracttype]
#[derive(Clone)]
pub struct Config {
    pub trigger_hf: u32, // scaled 1e4, e.g. 12500 = 1.25
    pub target_hf: u32,  // scaled 1e4, e.g. 13500 = 1.35
    pub max_repay: i128, // per-rescue cap, token stroops
    pub cooldown_secs: u64,
    // Graduated policy: below emergency_trigger, restore to the higher
    // emergency_target and the reserve floor may be used.
    pub emergency_trigger_hf: u32,
    pub emergency_target_hf: u32,
    pub reserve_floor: i128, // normal rescues may not spend below this
    pub bounty_bps: u32,     // caller bounty, bps of net repay
    pub max_bounty: i128,    // hard bounty cap per rescue
    pub max_price_age_secs: u64, // fresh-oracle guard
    pub daily_cap: i128,     // rolling 24h cumulative rescue spend cap
}

#[contracttype]
#[derive(Clone)]
pub struct PoolConfig {
    pub oracle: Address,
    pub min_collateral: i128,
    pub bstop_rate: u32,
    pub status: u32,
    pub max_positions: u32,
}
#[contracttype]
#[derive(Clone)]
pub struct ReserveConfig {
    pub index: u32,
    pub decimals: u32,
    pub c_factor: u32,
    pub l_factor: u32,
    pub util: u32,
    pub max_util: u32,
    pub r_base: u32,
    pub r_one: u32,
    pub r_two: u32,
    pub r_three: u32,
    pub reactivity: u32,
    pub supply_cap: i128,
    pub enabled: bool,
}
#[contracttype]
#[derive(Clone)]
pub struct ReserveData {
    pub d_rate: i128,
    pub b_rate: i128,
    pub ir_mod: i128,
    pub b_supply: i128,
    pub d_supply: i128,
    pub backstop_credit: i128,
    pub last_time: u64,
}
#[contracttype]
#[derive(Clone)]
pub struct Reserve {
    pub asset: Address,
    pub config: ReserveConfig,
    pub data: ReserveData,
    pub scalar: i128,
}
#[contracttype]
#[derive(Clone)]
pub enum OracleAsset {
    Stellar(Address),
    Other(Symbol),
}
#[contracttype]
#[derive(Clone)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}
/// Read-only HF snapshot computed by the contract from Blend + oracle.
#[contracttype]
#[derive(Clone)]
pub struct HfInfo {
    pub hf_scaled: u32, // 1e4 scale; u32::MAX when no debt
    pub coll_base: i128,
    pub liab_base: i128,
    pub debt_underlying: i128,
    pub collateral_underlying: i128,
    pub xlm_price: i128,
    pub usdc_price: i128,
    pub xlm_price_ts: u64,
    pub usdc_price_ts: u64,
}

#[contracttype]
#[derive(Clone)]
pub struct BlendRequest {
    pub amount: i128,
    pub request_type: u32, // Blend RequestType: SupplyCollateral=2, Borrow=4, Repay=5
    pub address: Address,
}

#[contracttype]
#[derive(Clone)]
pub struct Positions {
    pub liabilities: Map<u32, i128>,
    pub collateral: Map<u32, i128>,
    pub supply: Map<u32, i128>,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Keeper,
    Pool,
    Usdc,
    Xlm,
    Owner,
    Config,
    Reserve, // i128 accounting of owner's reserve held by contract
    LastRescue,
    Paused,
    UsdcReserveIndex, // Blend reserve index of USDC in the pinned pool
    XlmReserveIndex,
    /// Vec<(timestamp, combined repay+bounty)> for exact trailing-24h rolling cap.
    /// Hard bound: MIN_COOLDOWN_SECS (60s) caps live entries at 1,440
    /// (~50.6 KiB estimated footprint; instance byte limit not proven).
    /// Rescue prunes expired entries on every write. Kept per-entry (no
    /// hourly/daily buckets) so exact per-entry expiry is preserved.
    SpendLog,
}

fn get<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val> + soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(
    e: &Env,
    k: &DataKey,
) -> Option<T> {
    e.storage().instance().get(k)
}
fn must<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val> + soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(
    e: &Env,
    k: &DataKey,
) -> T {
    get(e, k).unwrap_or_else(|| panic_with_error!(e, Error::NotInitialized))
}
fn extend_ttl(e: &Env) {
    e.storage()
        .instance()
        .extend_ttl(DAY_LEDGERS, DAY_LEDGERS * 30);
}

/// Authorize this contract for a Blend pool `submit` call plus the token
/// transfer the pool will pull from this contract (spender == contract).
fn authorize_pool_submit(
    e: &Env,
    pool: &Address,
    from: &Address,
    spender: &Address,
    to: &Address,
    requests: &Vec<BlendRequest>,
    pull_token: &Address,
    pull_amount: i128,
) {
    let me = e.current_contract_address();
    let mut entries: Vec<InvokerContractAuthEntry> = vec![
        e,
        InvokerContractAuthEntry::Contract(SubContractInvocation {
            context: ContractContext {
                contract: pool.clone(),
                fn_name: symbol_short!("submit"),
                args: (from.clone(), spender.clone(), to.clone(), requests.clone()).into_val(e),
            },
            sub_invocations: vec![e],
        }),
    ];
    if pull_amount > 0 {
        entries.push_back(InvokerContractAuthEntry::Contract(SubContractInvocation {
            context: ContractContext {
                contract: pull_token.clone(),
                fn_name: Symbol::new(e, "transfer"),
                args: (me.clone(), pool.clone(), pull_amount).into_val(e),
            },
            sub_invocations: vec![e],
        }));
    }
    e.authorize_as_current_contract(entries);
}

fn pool_submit(e: &Env, to: &Address, requests: Vec<BlendRequest>, pull_token: &Address, pull_amount: i128) -> Positions {
    let pool: Address = must(e, &DataKey::Pool);
    let me = e.current_contract_address();
    authorize_pool_submit(e, &pool, &me, &me, to, &requests, pull_token, pull_amount);
    e.invoke_contract(&pool, &symbol_short!("submit"), (me.clone(), me, to.clone(), requests).into_val(e))
}

fn mul_div_floor(a: i128, b: i128, d: i128) -> i128 {
    assert!(d > 0, "divisor must be positive");
    a.checked_mul(b)
        .expect("overflow")
        .checked_div(d)
        .expect("division overflow")
}
fn mul_div_ceil(a: i128, b: i128, d: i128) -> i128 {
    assert!(d > 0, "divisor must be positive");
    assert!(a >= 0 && b >= 0, "negative input");
    let n = a.checked_mul(b).expect("overflow");
    let q = n / d;
    if n % d > 0 {
        q.checked_add(1).expect("overflow")
    } else {
        q
    }
}
fn pow10(n: u32) -> i128 {
    assert!(n <= 38, "pow10 exponent overflow");
    let mut r: i128 = 1;
    for _ in 0..n {
        r = r.checked_mul(10).expect("pow10 overflow");
    }
    r
}

/// Clamp a raw scaled HF into `[0, u32::MAX]`.
/// Negative values clamp to 0 (maximally unhealthy) rather than wrapping
/// near `u32::MAX` and masking as healthy; `hf_info` is read-only and
/// 0 is the fail-closed direction so the rescue path decides.
fn clamp_hf(raw: i128) -> u32 {
    raw.clamp(0, u32::MAX as i128) as u32
}

#[contract]
pub struct LiqWardKeeper;

#[contractimpl]
impl LiqWardKeeper {
    /// Atomic constructor: owner, keeper, pool/token ids and the USDC
    /// reserve index are bound in the same transaction that creates the
    /// contract. There is no separate initialize step, so no third party
    /// can claim a freshly created vault before its owner (Dot P0 #1).
    /// Naming an owner here obligates nobody: every fund-moving entry
    /// point still requires that owner's own signature.
    pub fn __constructor(e: Env, owner: Address, keeper: Address, pool: Address, usdc: Address, xlm: Address, usdc_reserve_index: u32, xlm_reserve_index: u32) {
        if usdc == xlm || usdc_reserve_index == xlm_reserve_index {
            panic_with_error!(&e, Error::InvalidConfig);
        }
        let usdc_res: Reserve = e.invoke_contract(&pool, &Symbol::new(&e, "get_reserve"), (usdc.clone(),).into_val(&e));
        let xlm_res: Reserve = e.invoke_contract(&pool, &Symbol::new(&e, "get_reserve"), (xlm.clone(),).into_val(&e));
        if usdc_res.asset != usdc
            || xlm_res.asset != xlm
            || usdc_res.config.index != usdc_reserve_index
            || xlm_res.config.index != xlm_reserve_index
        {
            panic_with_error!(&e, Error::InvalidConfig);
        }
        e.storage().instance().set(&DataKey::Owner, &owner);
        e.storage().instance().set(&DataKey::Keeper, &keeper);
        e.storage().instance().set(&DataKey::UsdcReserveIndex, &usdc_reserve_index);
        e.storage().instance().set(&DataKey::XlmReserveIndex, &xlm_reserve_index);
        e.storage().instance().set(&DataKey::Paused, &false);
        e.storage().instance().set(&DataKey::Pool, &pool);
        e.storage().instance().set(&DataKey::Usdc, &usdc);
        e.storage().instance().set(&DataKey::Xlm, &xlm);
        e.storage().instance().set(&DataKey::Reserve, &0i128);
        extend_ttl(&e);
        e.events().publish((symbol_short!("init"), owner), (keeper, pool));
    }

    /// Owner sets graduated policy. Bounds enforced on-chain.
    pub fn set_config(e: Env, owner: Address, trigger_hf: u32, target_hf: u32, max_repay: i128, cooldown_secs: u64,
        emergency_trigger_hf: u32, emergency_target_hf: u32, reserve_floor: i128,
        bounty_bps: u32, max_bounty: i128, max_price_age_secs: u64, daily_cap: i128) {
        owner.require_auth();
        Self::check_owner(&e, &owner);
        if trigger_hf <= HF_SCALE || trigger_hf >= target_hf || target_hf > 3 * HF_SCALE
            || max_repay <= 0 || cooldown_secs < MIN_COOLDOWN_SECS || cooldown_secs > 7 * 24 * 3600
            || emergency_trigger_hf <= HF_SCALE || emergency_trigger_hf >= trigger_hf
            || emergency_target_hf < target_hf || emergency_target_hf > 3 * HF_SCALE
            || reserve_floor < 0 || bounty_bps > 500 || max_bounty < 0
            || max_price_age_secs < 60 || max_price_age_secs > 3600 || daily_cap <= 0 {
            panic_with_error!(&e, Error::InvalidConfig);
        }
        let cfg = Config { trigger_hf, target_hf, max_repay, cooldown_secs,
            emergency_trigger_hf, emergency_target_hf, reserve_floor,
            bounty_bps, max_bounty, max_price_age_secs, daily_cap };
        e.storage().instance().set(&DataKey::Config, &cfg);
        extend_ttl(&e);
        e.events().publish((symbol_short!("config"), owner), (trigger_hf, target_hf, max_repay));
    }

    /// Owner deposits reserve (Blend USDC SAC token) into the vault.
    pub fn deposit_reserve(e: Env, owner: Address, amount: i128) -> i128 {
        owner.require_auth();
        Self::check_owner(&e, &owner);
        if amount <= 0 {
            panic_with_error!(&e, Error::InvalidAmount);
        }
        let usdc: Address = must(&e, &DataKey::Usdc);
        token::Client::new(&e, &usdc).transfer(&owner, &e.current_contract_address(), &amount);
        let reserve: i128 = must(&e, &DataKey::Reserve);
        let new_reserve = reserve.checked_add(amount).unwrap_or_else(|| panic_with_error!(&e, Error::InvalidAmount));
        e.storage().instance().set(&DataKey::Reserve, &new_reserve);
        extend_ttl(&e);
        e.events().publish((symbol_short!("deposit"), owner), (amount, new_reserve));
        new_reserve
    }

    /// Owner-only reserve withdrawal.
    pub fn withdraw_reserve(e: Env, owner: Address, amount: i128) -> i128 {
        owner.require_auth();
        Self::check_owner(&e, &owner);
        if amount <= 0 {
            panic_with_error!(&e, Error::InvalidAmount);
        }
        let reserve: i128 = must(&e, &DataKey::Reserve);
        if amount > reserve {
            panic_with_error!(&e, Error::InsufficientReserve);
        }
        let new_reserve = reserve - amount;
        e.storage().instance().set(&DataKey::Reserve, &new_reserve);
        let usdc: Address = must(&e, &DataKey::Usdc);
        token::Client::new(&e, &usdc).transfer(&e.current_contract_address(), &owner, &amount);
        extend_ttl(&e);
        e.events().publish((symbol_short!("withdraw"), owner), (amount, new_reserve));
        new_reserve
    }

    /// Open the contract-owned Blend position: owner funds XLM collateral,
    /// contract supplies it as collateral and borrows USDC to the owner.
    pub fn open_position(e: Env, owner: Address, collateral_xlm: i128, borrow_usdc: i128) {
        owner.require_auth();
        Self::check_owner(&e, &owner);
        if collateral_xlm <= 0 || borrow_usdc < 0 {
            panic_with_error!(&e, Error::InvalidAmount);
        }
        let xlm: Address = must(&e, &DataKey::Xlm);
        let usdc: Address = must(&e, &DataKey::Usdc);
        token::Client::new(&e, &xlm).transfer(&owner, &e.current_contract_address(), &collateral_xlm);
        let mut requests: Vec<BlendRequest> = vec![&e];
        requests.push_back(BlendRequest { amount: collateral_xlm, request_type: 2, address: xlm.clone() });
        if borrow_usdc > 0 {
            requests.push_back(BlendRequest { amount: borrow_usdc, request_type: 4, address: usdc });
        }
        pool_submit(&e, &owner, requests, &xlm, collateral_xlm);
        extend_ttl(&e);
        e.events().publish((symbol_short!("open"), owner), (collateral_xlm, borrow_usdc));
    }

    /// Contract-computed HF from the real Blend position + fresh oracle.
    /// Blend rounding replicated: collateral floor, liability ceil.
    pub fn hf_info(e: Env) -> HfInfo {
        Self::compute_hf(&e)
    }

    fn compute_hf(e: &Env) -> HfInfo {
        let pool: Address = must(e, &DataKey::Pool);
        let me = e.current_contract_address();
        let positions: Positions = e.invoke_contract(&pool, &Symbol::new(e, "get_positions"), (me,).into_val(e));
        let xlm: Address = must(e, &DataKey::Xlm);
        let usdc: Address = must(e, &DataKey::Usdc);
        let xlm_index: u32 = must(e, &DataKey::XlmReserveIndex);
        let usdc_index: u32 = must(e, &DataKey::UsdcReserveIndex);
        let xlm_res: Reserve = e.invoke_contract(&pool, &Symbol::new(e, "get_reserve"), (xlm.clone(),).into_val(e));
        let usdc_res: Reserve = e.invoke_contract(&pool, &Symbol::new(e, "get_reserve"), (usdc.clone(),).into_val(e));
        let coll_shares = positions.collateral.get(xlm_index).unwrap_or(0);
        let debt_shares = positions.liabilities.get(usdc_index).unwrap_or(0);
        let coll_under = mul_div_floor(coll_shares, xlm_res.data.b_rate, 1_000_000_000_000);
        // A debt-free position has no price-dependent health ratio.
        // Zero prices and timestamps explicitly mean no oracle read.
        if debt_shares == 0 {
            return HfInfo { hf_scaled: u32::MAX, coll_base: 0, liab_base: 0,
                debt_underlying: 0, collateral_underlying: coll_under,
                xlm_price: 0, usdc_price: 0, xlm_price_ts: 0, usdc_price_ts: 0 };
        }
        let pool_cfg: PoolConfig = e.invoke_contract(&pool, &Symbol::new(e, "get_config"), ().into_val(e));
        let oracle = pool_cfg.oracle;
        let xlm_pd: Option<PriceData> = e.invoke_contract(&oracle, &Symbol::new(e, "lastprice"),
            (OracleAsset::Stellar(xlm),).into_val(e));
        let usdc_pd: Option<PriceData> = e.invoke_contract(&oracle, &Symbol::new(e, "lastprice"),
            (OracleAsset::Stellar(usdc),).into_val(e));
        let xlm_pd = xlm_pd.unwrap_or_else(|| panic_with_error!(e, Error::PriceMissing));
        let usdc_pd = usdc_pd.unwrap_or_else(|| panic_with_error!(e, Error::PriceMissing));
        if xlm_pd.price <= 0 || usdc_pd.price <= 0 {
            panic_with_error!(e, Error::PriceMissing);
        }
        let coll_eff = mul_div_floor(coll_under, xlm_res.config.c_factor as i128, 10_000_000);
        let coll_base = mul_div_floor(xlm_pd.price, coll_eff, pow10(xlm_res.config.decimals));
        let debt_under = mul_div_ceil(debt_shares, usdc_res.data.d_rate, 1_000_000_000_000);
        let liab_eff = mul_div_ceil(debt_under, 10_000_000, usdc_res.config.l_factor as i128);
        let liab_base = mul_div_ceil(usdc_pd.price, liab_eff, pow10(usdc_res.config.decimals));
        // Clamp into [0, u32::MAX] before casting so negative values fail
        // closed to 0 (maximally unhealthy) and dust debt with large
        // collateral cannot wrap/truncate below trigger_hf.
        let hf_scaled = if liab_base == 0 {
            u32::MAX
        } else {
            clamp_hf(mul_div_floor(coll_base, HF_SCALE as i128, liab_base))
        };
        HfInfo { hf_scaled, coll_base, liab_base, debt_underlying: debt_under,
            collateral_underlying: coll_under, xlm_price: xlm_pd.price,
            usdc_price: usdc_pd.price, xlm_price_ts: xlm_pd.timestamp,
            usdc_price_ts: usdc_pd.timestamp }
    }

    /// Fresh-oracle guard: a price stamped in the FUTURE is rejected
    /// just like a stale one (Dot P0). Checked before the repay and
    /// again on the post-repay HF read.
    fn check_price_freshness(e: &Env, info: &HfInfo, now: u64, max_age: u64) {
        if info.xlm_price_ts > now || info.usdc_price_ts > now
            || now > info.xlm_price_ts.saturating_add(max_age)
            || now > info.usdc_price_ts.saturating_add(max_age) {
            panic_with_error!(e, Error::StalePrice);
        }
    }

    /// True rolling trailing-24h spend: sum of combined repay+bounty
    /// entries strictly younger than 24h (`ts + 86_400 > now`). Each entry
    /// expires on its own timestamp — there is no anchored day bucket to
    /// reset. Cooldown (min 60s) bounds SpendLog to at most 1,440 live
    /// entries (~50.6 KiB estimated footprint, limit not proven). No
    /// storage-format change is made here because exact per-entry expiry
    /// must be preserved.
    fn rolling_spent(e: &Env, now: u64) -> i128 {
        let log: Vec<(u64, i128)> = get(e, &DataKey::SpendLog).unwrap_or_else(|| Vec::new(e));
        let mut total: i128 = 0;
        for (ts, amt) in log.iter() {
            if ts.saturating_add(86_400) > now {
                total = total.checked_add(amt).expect("rolling spend overflow");
            }
        }
        total
    }

    /// Combined repay+bounty spent in the trailing 24h (read-only).
    pub fn rolling_spent_24h(e: Env) -> i128 {
        Self::rolling_spent(&e, e.ledger().timestamp())
    }

    // Booking and execution check the same current debt, floor and cap room.
    fn repay_plan(e: &Env, cfg: &Config, info: &HfInfo, reserve: i128, now: u64) -> (u32, i128, i128) {
        let emergency = info.hf_scaled < cfg.emergency_trigger_hf;
        let target = if emergency { cfg.emergency_target_hf } else { cfg.target_hf };
        // Exact repay: debt_max = coll_base*(HF_SCALE/target)*l_factor/1e7
        //              * 10^usdc_decimals / usdc_price   (floor, safe side)
        let pool: Address = must(e, &DataKey::Pool);
        let usdc: Address = must(e, &DataKey::Usdc);
        let usdc_res: Reserve = e.invoke_contract(&pool, &Symbol::new(e, "get_reserve"), (usdc.clone(),).into_val(&e));
        let debt_max = mul_div_floor(
            mul_div_floor(info.coll_base, HF_SCALE as i128, target as i128),
            usdc_res.config.l_factor as i128, 10_000_000);
        let debt_max = mul_div_floor(debt_max, pow10(usdc_res.config.decimals), info.usdc_price);
        if info.debt_underlying <= debt_max {
            panic_with_error!(e, Error::HfAboveTrigger);
        }
        // Exact minimum repay to the band target, plus a documented
        // +0.1% buffer so ceil-rounding cannot leave HF a tick short.
        // This is "minimum + buffer", not a bare exact minimum.
        let buffered = mul_div_ceil(info.debt_underlying - debt_max, 1001, 1000);
        let needed = core::cmp::min(buffered, info.debt_underlying);
        let spendable = if emergency { reserve } else { reserve - cfg.reserve_floor };
        // Strict target rule (Dot P0): if any cap leaves less than the
        // full needed repay, the rescue REJECTS before funds move.
        // A capped partial rescue below target never succeeds.
        if needed > cfg.max_repay {
            panic_with_error!(e, Error::CapExceeded);
        }
        if needed > spendable || needed <= 0 {
            panic_with_error!(e, Error::InsufficientReserve);
        }
        let repay = needed;
        // True rolling trailing-24h cap on COMBINED repay+bounty.
        let rolling = Self::rolling_spent(e, now);
        let cap_remaining = cfg.daily_cap.checked_sub(rolling).unwrap_or(0);
        if cap_remaining <= 0 || repay > cap_remaining {
            panic_with_error!(e, Error::DailyCapExceeded);
        }
        // Bounty room: whatever is left under BOTH the reserve floor
        // (via spendable) and the rolling daily cap after the repay.
        // The bounty shrinks to fit; it can never push the combined
        // spend past the floor or the cap (Dot P0).
        let reserve_room = spendable.checked_sub(repay).unwrap_or(0).max(0);
        let cap_room = cap_remaining.checked_sub(repay).unwrap_or(0).max(0);
        let bounty_room = core::cmp::min(reserve_room, cap_room);
        (target, repay, bounty_room)
    }

    /// Permissionless verified rescue: ANY caller may trigger, but the
    /// contract itself reads Blend + oracle, rejects stale prices and
    /// healthy positions, calculates the exact repay for the band
    /// target, verifies post-repay HF atomically, and pays a small
    /// bounded bounty. The caller supplies no number and cannot steer
    /// funds anywhere except Blend debt repayment + own bounty.
    pub fn rescue(e: Env, caller: Address) -> i128 {
        caller.require_auth();
        if get::<bool>(&e, &DataKey::Paused).unwrap_or(false) {
            panic_with_error!(&e, Error::Paused);
        }
        let cfg: Config = must(&e, &DataKey::Config);
        let now = e.ledger().timestamp();
        if let Some(last) = get::<u64>(&e, &DataKey::LastRescue) {
            if now < last.saturating_add(cfg.cooldown_secs) {
                panic_with_error!(&e, Error::CooldownActive);
            }
        }
        let info = Self::compute_hf(&e);
        if info.debt_underlying <= 0 {
            panic_with_error!(&e, Error::NoDebt);
        }
        // Fresh-oracle guard: both prices recent AND not future-stamped.
        Self::check_price_freshness(&e, &info, now, cfg.max_price_age_secs);
        if info.hf_scaled >= cfg.trigger_hf {
            panic_with_error!(&e, Error::HfAboveTrigger);
        }
        let reserve: i128 = must(&e, &DataKey::Reserve);
        let (target, repay, bounty_room) = Self::repay_plan(&e, &cfg, &info, reserve, now);
        let usdc: Address = must(&e, &DataKey::Usdc);
        let me = e.current_contract_address();
        let vault_before = token::Client::new(&e, &usdc).balance(&me);
        let mut requests: Vec<BlendRequest> = vec![&e];
        requests.push_back(BlendRequest { amount: repay, request_type: 5, address: usdc.clone() });
        pool_submit(&e, &me.clone(), requests, &usdc, repay);
        let vault_after = token::Client::new(&e, &usdc).balance(&me);
        let net_spent = vault_before - vault_after;
        if net_spent < 0 || net_spent > repay {
            panic_with_error!(&e, Error::InvalidAmount);
        }
        // Postcondition: prices still fresh on the post-repay read,
        // HF actually improved AND reached the band target —
        // otherwise the whole transaction reverts (atomic rollback).
        let after = Self::compute_hf(&e);
        if after.debt_underlying > 0 {
            Self::check_price_freshness(&e, &after, now, cfg.max_price_age_secs);
        }
        if after.hf_scaled <= info.hf_scaled || after.hf_scaled < target {
            panic_with_error!(&e, Error::HfNotRestored);
        }
        // Bounded caller bounty from reserve, additionally clamped to
        // the pre-computed room so combined repay+bounty respects the
        // reserve floor and the rolling daily cap.
        let mut bounty = mul_div_floor(net_spent, cfg.bounty_bps as i128, 10_000);
        if bounty > cfg.max_bounty { bounty = cfg.max_bounty; }
        if bounty > bounty_room { bounty = bounty_room; }
        if bounty > reserve - net_spent { bounty = reserve - net_spent; }
        if bounty < 0 { bounty = 0; }
        if bounty > 0 {
            token::Client::new(&e, &usdc).transfer(&me, &caller, &bounty);
        }
        let new_reserve = reserve - net_spent - bounty;
        e.storage().instance().set(&DataKey::Reserve, &new_reserve);
        e.storage().instance().set(&DataKey::LastRescue, &now);
        // Append combined spend to the rolling log, pruning expired.
        let old_log: Vec<(u64, i128)> = get(&e, &DataKey::SpendLog).unwrap_or_else(|| Vec::new(&e));
        let mut log: Vec<(u64, i128)> = Vec::new(&e);
        for (ts, amt) in old_log.iter() {
            if ts.saturating_add(86_400) > now {
                log.push_back((ts, amt));
            }
        }
        let combined_spend = net_spent
            .checked_add(bounty)
            .unwrap_or_else(|| panic_with_error!(&e, Error::InvalidAmount));
        log.push_back((now, combined_spend));
        e.storage().instance().set(&DataKey::SpendLog, &log);
        extend_ttl(&e);
        e.events().publish((symbol_short!("rescue"), caller),
            (info.hf_scaled, after.hf_scaled, net_spent, bounty, new_reserve));
        new_reserve
    }

    /// Owner rotates the authorized keeper (new keeper must also sign).
    pub fn rotate_keeper(e: Env, owner: Address, new_keeper: Address) {
        owner.require_auth();
        Self::check_owner(&e, &owner);
        new_keeper.require_auth();
        e.storage().instance().set(&DataKey::Keeper, &new_keeper);
        extend_ttl(&e);
        e.events().publish((symbol_short!("rotate"), owner), new_keeper);
    }

    /// Owner pause switch: paused vault cannot rescue.
    pub fn set_paused(e: Env, owner: Address, paused: bool) {
        owner.require_auth();
        Self::check_owner(&e, &owner);
        e.storage().instance().set(&DataKey::Paused, &paused);
        extend_ttl(&e);
        e.events().publish((symbol_short!("pause"), owner), paused);
    }

    /// Owner repays the contract's Blend debt from the owner's own wallet
    /// (not the rescue reserve). This is the exit path Dot flagged as
    /// missing (P0 #2): repay to zero here, then `close_position`
    /// withdraws the collateral. Works while paused, so a pause can never
    /// trap the owner's collateral.
    /// Returns the NET amount the owner actually spent (requested amount
    /// minus any excess the pool refunded).
    pub fn owner_repay(e: Env, owner: Address, amount: i128) -> i128 {
        owner.require_auth();
        Self::check_owner(&e, &owner);
        if amount <= 0 {
            panic_with_error!(&e, Error::InvalidAmount);
        }
        // Zero-debt guard: never take owner funds when there is nothing
        // to repay (pool would refund or revert; either way, reject here
        // before any transfer so funds stay untouched).
        let pool: Address = must(&e, &DataKey::Pool);
        let me = e.current_contract_address();
        let positions: Positions = e.invoke_contract(
            &pool,
            &Symbol::new(&e, "get_positions"),
            (me.clone(),).into_val(&e),
        );
        let usdc_index: u32 = must(&e, &DataKey::UsdcReserveIndex);
        if positions.liabilities.get(usdc_index).unwrap_or(0) <= 0 {
            panic_with_error!(&e, Error::NoDebt);
        }
        let usdc: Address = must(&e, &DataKey::Usdc);
        let owner_before = token::Client::new(&e, &usdc).balance(&owner);
        // Owner-exit P0 fix (Dot, 2026-12-27): snapshot the vault balance
        // BEFORE the owner's transfer. Anyone can send this exact token
        // straight to the vault, so the balance can sit above recorded
        // reserve by an unsolicited surplus. That pre-existing surplus is
        // not the owner's repay excess and must be preserved untouched:
        // sweeping it to the owner made net_spent negative whenever the
        // surplus exceeded the debt, reverting valid repay and overpay
        // alike and trapping the collateral behind close_position.
        let reserve: i128 = must(&e, &DataKey::Reserve);
        let vault_before = token::Client::new(&e, &usdc).balance(&me);
        // Floor the vault must still hold after this call: recorded
        // reserve plus any pre-existing surplus (== vault_before when a
        // surplus exists, == reserve when the vault was exactly funded).
        let keep_floor = if vault_before > reserve { vault_before } else { reserve };
        token::Client::new(&e, &usdc).transfer(&owner, &me, &amount);
        let mut requests: Vec<BlendRequest> = vec![&e];
        requests.push_back(BlendRequest { amount, request_type: 5, address: usdc.clone() });
        // Dot P0 edge: refund recipient is the OWNER, not the vault.
        // Blend sends any repay excess to the submit `to` address; with
        // `to` = vault that refund would sit in the vault outside reserve
        // accounting. With `to` = owner it returns straight to the owner.
        pool_submit(&e, &owner, requests, &usdc, amount);
        // Belt and braces: if the pool instead pulled only the applied
        // amount, the unspent excess is still sitting in the vault —
        // sweep back only the INCREMENTAL excess above the pre-call
        // floor (reserve + pre-existing surplus), so no owner funds
        // strand outside the reserve ledger and the surplus is never
        // touched.
        let vault_bal = token::Client::new(&e, &usdc).balance(&me);
        if vault_bal > keep_floor {
            token::Client::new(&e, &usdc).transfer(&me, &owner, &(vault_bal - keep_floor));
        }
        // Invariant: this call must never leave the vault below recorded
        // reserve when it started at or above it. (A vault already below
        // reserve before the call is a pre-existing broken state; exit
        // must not be trapped further, so that case is not reverted here.)
        if vault_before >= reserve
            && token::Client::new(&e, &usdc).balance(&me) < reserve
        {
            panic_with_error!(&e, Error::InvalidAmount);
        }
        let net_spent = owner_before - token::Client::new(&e, &usdc).balance(&owner);
        if net_spent < 0 || net_spent > amount {
            panic_with_error!(&e, Error::InvalidAmount);
        }
        extend_ttl(&e);
        e.events().publish((symbol_short!("ownrepay"), owner), net_spent);
        net_spent
    }

    /// Owner exit: withdraw XLM collateral back to owner, only when the
    /// contract has zero liabilities on the pool (debt fully repaid).
    pub fn close_position(e: Env, owner: Address, collateral_xlm: i128) {
        owner.require_auth();
        Self::check_owner(&e, &owner);
        if collateral_xlm <= 0 {
            panic_with_error!(&e, Error::InvalidAmount);
        }
        let pool: Address = must(&e, &DataKey::Pool);
        let me = e.current_contract_address();
        let positions: Positions = e.invoke_contract(
            &pool,
            &Symbol::new(&e, "get_positions"),
            (me.clone(),).into_val(&e),
        );
        for (_, v) in positions.liabilities.iter() {
            if v > 0 {
                panic_with_error!(&e, Error::DebtOutstanding);
            }
        }
        let xlm: Address = must(&e, &DataKey::Xlm);
        let mut requests: Vec<BlendRequest> = vec![&e];
        // Blend RequestType::WithdrawCollateral = 3; pool sends to owner.
        requests.push_back(BlendRequest { amount: collateral_xlm, request_type: 3, address: xlm.clone() });
        let asset = token::Client::new(&e, &xlm);
        let before = asset.balance(&owner);
        pool_submit(&e, &owner, requests, &xlm, 0);
        let received = asset.balance(&owner).checked_sub(before)
            .unwrap_or_else(|| panic_with_error!(&e, Error::InvalidAmount));
        if received < 0 { panic_with_error!(&e, Error::InvalidAmount); }
        extend_ttl(&e);
        e.events().publish((symbol_short!("close"), owner), received);
    }

    pub fn is_paused(e: Env) -> bool {
        get(&e, &DataKey::Paused).unwrap_or(false)
    }
    pub fn get_reserve(e: Env) -> i128 {
        must(&e, &DataKey::Reserve)
    }
    pub fn get_config(e: Env) -> Option<Config> {
        get(&e, &DataKey::Config)
    }
    pub fn get_owner(e: Env) -> Option<Address> {
        get(&e, &DataKey::Owner)
    }
    pub fn get_keeper(e: Env) -> Address {
        must(&e, &DataKey::Keeper)
    }

    fn check_owner(e: &Env, owner: &Address) {
        match get::<Address>(e, &DataKey::Owner) {
            Some(existing) if existing == *owner => {}
            _ => panic_with_error!(e, Error::OwnerMismatch),
        }
    }
}

#[cfg(test)]
mod test;

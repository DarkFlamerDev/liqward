    // Testnet only. One isolated Blend position per instance.
    pub fn booking(e: Env) -> (Option<Address>, u64, u64) {
        let now = e.ledger().timestamp();
        let end = get::<u64>(&e, &DataKey::Expiry).unwrap_or(0);
        let free = get::<u64>(&e, &DataKey::LastRescue).map(|last| {
            let cfg: Config = must(&e, &DataKey::Config);
            last.saturating_add(cfg.cooldown_secs)
        }).unwrap_or(0);
        (if now < end { get::<Address>(&e, &DataKey::Guest) } else { None }, end.max(free), now)
    }

    pub fn reserve_demo(e: Env, guest: Address) -> u64 {
        guest.require_auth();
        let (_, ready, now) = Self::booking(e.clone());
        if now < ready { panic_with_error!(&e, Error::CooldownActive); }
        if get::<bool>(&e,&DataKey::Paused).unwrap_or(false) { panic_with_error!(&e, Error::Paused); }
        let cfg: Config = must(&e,&DataKey::Config);
        let prior = get::<i128>(&e,&DataKey::Refill).unwrap_or(0);
        let mut reserve: i128 = must(&e,&DataKey::Reserve);
        // Only restore a completed demo. Borrowed tokens never go to the guest.
        if prior > 0 {
            let asset: Address = must(&e,&DataKey::Usdc);
            let me = e.current_contract_address();
            let client = token::Client::new(&e,&asset);
            let before = client.balance(&me);
            let requests = vec![&e, BlendRequest{amount:prior,request_type:4,address:asset.clone()}];
            pool_submit(&e,&me,requests,&asset,0);
            if client.balance(&me)-before != prior {panic_with_error!(&e, Error::InvalidAmount);}
            reserve += prior;
            e.storage().instance().set(&DataKey::Reserve,&reserve);
            e.storage().instance().set(&DataKey::Refill,&0i128);
        }
        let info = Self::compute_hf(&e);
        Self::check_price_freshness(&e,&info,now,cfg.max_price_age_secs);
        if info.debt_underlying <= 0 || info.hf_scaled < 10500 || info.hf_scaled >= cfg.trigger_hf {
            panic_with_error!(&e, Error::InvalidConfig);
        }
        // Conservative upper bound including rounding for the demo's 30 USDC debt.
        let required = (info.debt_underlying + 2)/3;
        let available = if info.hf_scaled < cfg.emergency_trigger_hf { reserve } else { reserve - cfg.reserve_floor };
        if available < required || cfg.max_repay < required || Self::rolling_spent(&e,now)+required > cfg.daily_cap {
            panic_with_error!(&e,Error::InsufficientReserve);
        }
        let until = now + 900;
        e.storage().instance().set(&DataKey::Guest,&guest);
        e.storage().instance().set(&DataKey::Expiry,&until);
        extend_ttl(&e);
        until
    }

    pub fn rescue(e: Env, caller: Address, until: u64) -> i128 {
        caller.require_auth();
        let (who, end, _) = Self::booking(e.clone());
        if who != Some(caller.clone()) || until != end {panic_with_error!(&e, Error::Unauthorized);}
        e.storage().instance().remove(&DataKey::Expiry);
        e.storage().instance().remove(&DataKey::Guest);

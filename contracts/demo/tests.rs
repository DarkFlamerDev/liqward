#[test]
fn private_roundtrip(){
    let (e,v,_,owner,_,_,_,_)=setup();
    let c=LiqWardKeeperClient::new(&e,&v);
    c.set_config(&owner,&12500,&13500,&100_0000000,&60,&11500,&14500,&0,&0,&0,&1800,&500_0000000);
    c.open_position(&owner,&100_0000000,&30_0000000);
    c.deposit_reserve(&owner,&15_0000000);
    let a=Address::generate(&e);
    let b=Address::generate(&e);
    assert!(c.try_rescue(&a,&0).is_err());
    let end=c.reserve_demo(&a);
    assert_eq!(end,1800000900);
    assert!(c.try_reserve_demo(&b).is_err());
    assert!(c.try_rescue(&b,&end).is_err());
    assert!(c.try_rescue(&a,&(end-1)).is_err());
    e.ledger().set_timestamp(end);
    assert!(c.try_rescue(&a,&end).is_err());
    let next=c.reserve_demo(&b);
    assert!(c.rescue(&b,&next)<15_0000000);
    assert!(c.try_rescue(&b,&next).is_err());
    assert!(c.try_reserve_demo(&a).is_err());
    e.ledger().set_timestamp(end+60);
    c.reserve_demo(&a);
    assert_eq!(c.get_reserve(),15_0000000);
    assert_eq!(c.hf_info().debt_underlying,30_0000000);
}

#[test]
fn booking_honors_configured_floor_and_cooldown(){
    let (e,v,_,owner,_,_,_,_)=setup();
    let c=LiqWardKeeperClient::new(&e,&v);
    let guest=Address::generate(&e);
    c.open_position(&owner,&100_0000000,&30_0000000);
    c.deposit_reserve(&owner,&15_0000000);
    let configure=|floor:i128| c.set_config(&owner,&12500,&13500,&100_0000000,&1200,&11500,&14500,&floor,&0,&0,&1800,&500_0000000);
    configure(14_0000000);
    assert!(c.try_reserve_demo(&guest).is_err());
    // Four spendable USDC cover the exact normal repayment, below debt / 3.
    configure(11_0000000);
    let end=c.reserve_demo(&guest);
    c.rescue(&guest,&end);
    e.ledger().set_timestamp(1_800_000_060);
    assert!(c.try_reserve_demo(&guest).is_err());
    e.ledger().set_timestamp(1_800_001_200);
    c.reserve_demo(&guest);
}

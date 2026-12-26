import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePosition, findMinimumDebtShareReduction } from './rescue-reference.mjs';

const S7=10000000n, S12=1000000000000n;
const reserve=(overrides={})=>({asset:'XLM',decimals:7,collateralShares:0n,debtShares:0n,bRate:S12,dRate:S12,cFactor:9000000n,lFactor:9500000n,price:S7,priceTimestamp:1000,...overrides});
const snapshot=(reserves,overrides={})=>({reserves,oracleDecimals:7,ledgerTimestamp:1000,maxOracleAge:300,...overrides});
const standard=()=>snapshot([reserve({collateralShares:100n*S7,price:4200000n}),reserve({asset:'BLEND_USDC',debtShares:30n*S7})]);

test('real Blend-shaped rounding sees risk missed by simplified HF',()=>{
  const out=evaluatePosition(standard());
  assert.equal(out.collateralBase,378000000n);
  assert.equal(out.liabilityBase,315789474n);
  assert.equal(out.hf,11969999n);
  assert.ok(out.hf<12500000n);
});
test('minimum share reduction reaches 1.35; one stroop less does not',()=>{
  const x=standard();
  assert.equal(findMinimumDebtShareReduction(x,'BLEND_USDC',13500000n),34000000n);
  x.reserves[1].debtShares-=33999999n;
  assert.equal(evaluatePosition(x).hf,13499999n);
  x.reserves[1].debtShares-=1n;
  assert.equal(evaluatePosition(x).hf,13500000n);
});
test('accrued liability cannot be ignored',()=>{
  const x=standard();
  x.reserves[1].dRate=1050000000000n;
  assert.equal(evaluatePosition(x).hf,11399999n);
});
test('no debt is an explicit safe state, not Infinity or NaN',()=>{
  const x=standard();
  x.reserves[1].debtShares=0n;
  const out=evaluatePosition(x);
  assert.equal(out.hf,null);
  assert.equal(out.status,'NO_DEBT');
  assert.equal(findMinimumDebtShareReduction(x,'BLEND_USDC',13500000n),0n);
});
test('official Blend mixed-decimal fixture matches expected aggregate bases',()=>{
  // Blend health_factor.rs test_calculate_from_positions; source references in README.
  const x=snapshot([
    reserve({asset:'A',collateralShares:1001234567n,debtShares:15000000n,cFactor:7500000n,lFactor:7500000n}),
    reserve({asset:'B',decimals:9,debtShares:50987654321n,bRate:1100000000000n,dRate:1150000000000n,cFactor:8500000n,lFactor:8000000n,price:25000000n}),
    reserve({asset:'C',decimals:6,collateralShares:250000n,bRate:1001100000000n,dRate:1001200000000n,cFactor:7500000n,lFactor:7500000n,price:10000000000n}),
  ]);
  const v=evaluatePosition(x);
  assert.equal(v.collateralBase,2627985925n);
  assert.equal(v.liabilityBase,1852368828n);
  assert.equal(v.collateralRaw,3503984567n);
  assert.equal(v.liabilityRaw,1480895062n);
});
test('HF calculation rounds down at exact boundary',()=>{
  const x=snapshot([reserve({asset:'A',collateralShares:91234567n,debtShares:91000000n,cFactor:S7,lFactor:S7})]);
  assert.equal(evaluatePosition(x).hf,10025776n);
});
test('stale, future and nonpositive oracle inputs fail closed',()=>{
  for (const p of [{priceTimestamp:699},{priceTimestamp:1001},{price:0n},{price:-1n}]) {
    const x=standard(); Object.assign(x.reserves[0],p);
    assert.throws(()=>evaluatePosition(x),/oracle/);
  }
});
test('price at allowed freshness boundary is accepted',()=>{
  const x=standard(); x.reserves[0].priceTimestamp=700;
  assert.equal(evaluatePosition(x).hf,11969999n);
});
test('negative balances, zero used rate, zero debt factor and unsafe types reject',()=>{
  for (const p of [{debtShares:-1n},{dRate:0n},{lFactor:0n},{debtShares:30.5},{decimals:19}]) {
    const x=standard(); Object.assign(x.reserves[1],p);
    assert.throws(()=>evaluatePosition(x));
  }
});
test('duplicate rows cannot double-count assets',()=>{
  const x=standard();x.reserves.push({...x.reserves[0]});
  assert.throws(()=>evaluatePosition(x),/duplicate/);
});
test('selected debt alone might not reach target; never claim rescue achieved',()=>{
  const x=snapshot([reserve({asset:'A',collateralShares:20n*S7}),reserve({asset:'B',debtShares:10n*S7}), reserve({asset:'C',debtShares:30n*S7})]);
  assert.equal(findMinimumDebtShareReduction(x,'B',13500000n),null);
});
test('already healthy requires zero shares, input target must be positive',()=>{
  const x=standard();
  assert.equal(findMinimumDebtShareReduction(x,'BLEND_USDC',10000000n),0n);
  assert.throws(()=>findMinimumDebtShareReduction(x,'BLEND_USDC',0n));
  assert.throws(()=>findMinimumDebtShareReduction(x,'UNKNOWN',13500000n));
});

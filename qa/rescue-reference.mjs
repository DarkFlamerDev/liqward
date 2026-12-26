// Independent, read-only QA reference. Not a price feed, contract, or trade executor.
// Quantities are BigInt raw units; factor scale 10^7, reserve accrual scale 10^12.
const F = 10_000_000n, R = 1_000_000_000_000n;
const floor = (a,b,d) => a*b/d;
const ceil = (a,b,d) => (a*b+d-1n)/d;

function raw(name, x, positive=false) {
  if (typeof x !== 'bigint' || x < 0n || (positive && x === 0n)) {
    throw new RangeError(`${name} must be ${positive?'positive':'nonnegative'} BigInt`);
  }
  return x;
}
function safeInt(name, v, max=Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(v) || v < 0 || v > max) throw new RangeError(name);
  return v;
}
function snapshotScale(s) {
  return 10n ** BigInt(safeInt('oracle decimals',s.oracleDecimals,18));
}
export function evaluatePosition(s) {
  const scalar=snapshotScale(s);
  const now=safeInt('ledgerTimestamp',s.ledgerTimestamp);
  const age=safeInt('maxOracleAge',s.maxOracleAge);
  if (!Array.isArray(s.reserves)) throw new TypeError('reserves must be an array');
  let collateralBase=0n,liabilityBase=0n,collateralRaw=0n,liabilityRaw=0n;
  const seen=new Set();
  for (const r of s.reserves) {
    if (typeof r.asset!=='string' || !r.asset || seen.has(r.asset)) throw new Error('missing/duplicate asset');
    seen.add(r.asset);
    const b=raw('collateral shares',r.collateralShares),d=raw('debt shares',r.debtShares);
    if (b===0n && d===0n) continue;
    const assetScale=10n**BigInt(safeInt('asset decimals',r.decimals,18));
    const p=raw('oracle price',r.price,true);
    const t=safeInt('oracle timestamp',r.priceTimestamp);
    if (t>now || now-t>age) throw new RangeError('oracle future or stale');
    if (b>0n) {
      const underlying=floor(b,raw('bRate',r.bRate,true),R);
      const adjusted=floor(underlying,raw('cFactor',r.cFactor),F);
      collateralRaw+=floor(p,underlying,assetScale);
      collateralBase+=floor(p,adjusted,assetScale);
    }
    if (d>0n) {
      const underlying=ceil(d,raw('dRate',r.dRate,true),R);
      const adjusted=ceil(underlying,F,raw('lFactor',r.lFactor,true));
      liabilityRaw+=ceil(p,underlying,assetScale);
      liabilityBase+=ceil(p,adjusted,assetScale);
    }
  }
  return {collateralBase,liabilityBase,collateralRaw,liabilityRaw,scalar,
    hf:liabilityBase===0n?null:floor(collateralBase,scalar,liabilityBase),
    status:liabilityBase===0n?'NO_DEBT':'DEBT_PRESENT'};
}

// Inputs are one consistent supplied snapshot. Result is shares, NOT underlying
// token quantity. Null = selected debt even fully reduced cannot meet target.
export function findMinimumDebtShareReduction(s,asset,targetHf7) {
  raw('target HF (scale 10^7)',targetHf7,true);
  const initial=evaluatePosition(s);
  const selected=s.reserves.find(r=>r.asset===asset);
  if (!selected) throw new Error('unknown debt asset');
  const target=ceil(targetHf7,initial.scalar,F);
  const reaches=v=>v.hf===null || v.hf>=target;
  if (reaches(initial)) return 0n;
  const max=selected.debtShares;
  const after=n=>evaluatePosition({...s,reserves:s.reserves.map(r=>r.asset===asset
    ?{...r,debtShares:r.debtShares-n}:r)});
  if (!reaches(after(max))) return null;
  let low=0n,high=max;
  while(low<high){
    const mid=(low+high)/2n;
    if (reaches(after(mid))) high=mid;
    else low=mid+1n;
  }
  return low;
}

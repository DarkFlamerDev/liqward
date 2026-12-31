const assert = require('node:assert/strict');
const vm = require('node:vm');
const html = require('node:fs').readFileSync(__dirname+'/../index.html','utf8');
const status = {};
let response;
const ctx = vm.createContext({
  $: () => status,
  window: {freighterApi: {isConnected: () => response}},
  ensureFreighter: async () => true, setTimeout, clearTimeout
});
vm.runInContext(html.slice(html.indexOf('var walletProbe='),html.indexOf('$("#wallet-choices").addEventListener("close"'))+
  html.match(/function srWithTimeout[^]*?\n}/)[0],ctx);
(async()=>{
  for(const [value,expected] of [
    [{isConnected:true},/^Browser wallet detected/],
    [{isConnected:false},/^No Varial/],
    [{error:'locked'},/^Wallet extension unavailable/],
    [{isConnected:'false'},/^Wallet extension unavailable/]
  ]){
    response=value;
    await ctx.checkBrowserWallet();
    assert.match(status.textContent,expected);
    assert.equal(status.disabled,value.isConnected!==true);
  }
  let release;
  response=new Promise(resolve=>{release=resolve});
  const earlier=ctx.checkBrowserWallet();
  await new Promise(resolve=>setImmediate(resolve));
  response={isConnected:false};
  await ctx.checkBrowserWallet();
  release({isConnected:true});
  await earlier;
  assert.match(status.textContent,/^No Varial/);
  console.log('5 browser wallet detection checks passed');
})();

const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
let count=0;
for(const r of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){new vm.Script(r[1]);count++}
assert.ok(count>=6);
const pool=require('../contracts/demo/testnet.json');
assert.equal(new Set(pool.contracts).size,3);
assert.ok(html.includes(JSON.stringify(pool.contracts).replaceAll('","','", "')));
assert.ok(!pool.contracts.some(id=>id.startsWith('CD6QHCP')));
console.log(count,'inline scripts parse; three separate demo IDs match deploy record');

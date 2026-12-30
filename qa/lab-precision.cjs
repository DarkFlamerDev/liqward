const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const source = html.slice(html.indexOf('function num(id)'), html.indexOf('function initEval()'));
const input = {validity:{valid:true}};
const sandbox = {$: () => input};
vm.runInNewContext(source, sandbox);
for (const [step,valid,invalid] of [
  ['0.0000001',[0,1e-7,3.4033881,1e8],[1e-20,0.00000011]],
  ['0.001',[1.197,1.25],[1e-20,1.1975]],
  ['1',[0,1800,1801],[0.5,1e-20]]
]){
  input.step=step;
  for (const x of [...valid,...invalid]){
    input.valueAsNumber=x;
    assert.equal(sandbox.num('test'),valid.includes(x)?x:NaN);
  }
}
assert.equal(sandbox.reserveNeeded(300,1.197,1.35),34.034);
console.log('15 numeric cases and buffered repayment passed');

const test = require('node:test');
const assert = require('node:assert/strict');
const {card,nextInterval,review,queue,encode,decode} = require('./deck');
const initial = card({question:'Q',answer:'A'});
const now = 1700000000000;

test('new-card ratings and interval ceiling', () => {
  assert.deepEqual(['again','hard','good','easy'].map(g=>nextInterval(0,g)),[0,1,2,4]);
  assert.equal(nextInterval(3,'hard'),4);
  assert.equal(nextInterval(180,'easy'),365);
  assert.throws(()=>nextInterval(2,'invalid'));
});
test('again resets interval, due exactly after five minutes', () => {
  const next = review({...initial,interval:12},'again',now);
  assert.equal(next.interval,0);
  assert.deepEqual(queue([next],'',now+299999),[]);
  assert.equal(queue([next],'',now+300000).length,1);
});
test('successful recall increases intervals and preserves old card', () => {
  const good = review(initial,'good',now);
  const easy = review(good,'easy',good.due);
  assert.equal(easy.due,now+9*86400000);
  assert.equal(easy.seen,2);
  assert.equal(initial.seen,0);
});
test('queue selects due items for one subject with stable ties', () => {
  const all = [initial,{...initial,due:now-2},{...initial,topic:'B'},{...initial,due:now+1}];
  assert.deepEqual(queue(all,'',now).map(row=>row.index),[0,2,1]);
  assert.deepEqual(queue(all,'Общее',now).map(row=>row.index),[0,1]);
});
test('minimal import and progress export roundtrip', () => {
  const text = JSON.stringify({version:1,cards:[{question:'Q',answer:'A'}]});
  assert.deepEqual(decode(text),[initial]);
  const saved = [review(initial,'hard',now)];
  assert.deepEqual(decode(encode(saved)),saved);
});
test('reject invalid imported cards without coercion', () => {
  for (const patch of [{due:-1},{due:9e15},{interval:0.25},{seen:null},{answer:'  '},{topic:12}]) {
    assert.throws(()=>decode(JSON.stringify({version:1,cards:[initial,{...initial,...patch}]})));
  }
  for (const text of ['{','null','{}','{"version":1,"cards":null}']) assert.throws(()=>decode(text));
  assert.throws(()=>encode(Array(501).fill(initial)));
});

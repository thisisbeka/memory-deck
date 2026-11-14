'use strict';

const day = 86400000;
const limit = 2 * 1024 * 1024;
const grades = ['again','hard','good','easy'];

function textField(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    throw Error('Заполните все поля и проверьте длину текста.');
  }
  return value.trim();
}

function card(value) {
  if (!value || typeof value !== 'object') throw Error('Неверная карточка.');
  const {interval = 0,due = 0,seen = 0} = value;
  if (![interval,due,seen].every(Number.isSafeInteger) || interval < 0 || interval > 365 ||
      due < 0 || due > 8640000000000000 || seen < 0 || seen > 1000000000) {
    throw Error('Проверьте интервал, дату и счётчик повторений.');
  }
  return {
    question:textField(value.question,360), answer:textField(value.answer,1600),
    topic:textField(value.topic ?? 'Общее',50),
    interval,due,seen
  };
}

function nextInterval(current, grade) {
  if (!grades.includes(grade)) throw Error('Неизвестная оценка.');
  if (grade === 'again') return 0;
  if (current === 0) return {hard:1,good:2,easy:4}[grade];
  const factor = {hard:1.25,good:2,easy:3.5}[grade];
  return Math.min(365,Math.ceil(current * factor));
}

function review(entry, grade, now) {
  const interval = nextInterval(entry.interval,grade);
  const delay = interval ? interval * day : 5 * 60000;
  return card({...entry,interval,due:now+delay,seen:entry.seen+1});
}

function queue(cards,topic,now) {
  return cards.map((entry,index)=>({entry,index}))
    .filter(({entry}) => !topic || entry.topic === topic)
    .sort((a,b) => a.entry.due-b.entry.due || a.index-b.index)
    .filter(({entry}) => entry.due <= now);
}

function encode(cards) {
  if (!Array.isArray(cards) || cards.length > 500) throw Error('В колоде допускается до 500 карточек.');
  const json = JSON.stringify({version:1,cards:cards.map(card)});
  if (new TextEncoder().encode(json).length > limit) throw Error('Колода больше 2 МиБ.');
  return json;
}

function decode(text) {
  if (new TextEncoder().encode(text).length > limit) throw Error('Файл больше 2 МиБ.');
  let data;
  try { data = JSON.parse(text.replace(/^\uFEFF/,'')); }
  catch { throw Error('Файл не содержит корректный JSON.'); }
  if (data?.version !== 1) throw Error('Ожидается колода версии 1.');
  return JSON.parse(encode(data.cards)).cards;
}

if (typeof module !== 'undefined') module.exports = {card,nextInterval,review,queue,encode,decode};

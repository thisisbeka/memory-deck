'use strict';

const $ = id => document.getElementById(id);
const key = 'memory-deck.v1';
const examples = [
  ['География','Какой океан самый глубокий?','Тихий океан. В нём находится Марианская впадина.'],
  ['География','В каком полушарии находится Антарктида?','В Южном полушарии.'],
  ['География','Какое озеро самое глубокое в мире?','Байкал. Максимальная глубина составляет около 1642 м.'],
  ['География','Как называется линия нулевой широты?','Экватор.'],
  ['Физика','В каких единицах СИ измеряют мощность?','В ваттах. Один ватт равен одному джоулю в секунду.'],
  ['Физика','Как связаны частота и период колебаний?','Частота равна единице, делённой на период.'],
  ['Физика','Что измеряют в паскалях?','Давление и механическое напряжение.'],
  ['Физика','Чему примерно равна скорость света в вакууме?','Около 300 000 км/с.']
].map(([topic,question,answer]) => card({topic,question,answer}));

let cards = structuredClone(examples);
let active = -1;
let editing;
let undo;
let revealed = false;
let timer;
try {
  const raw = localStorage.getItem(key);
  if (raw !== null) cards = decode(raw);
} catch { $('warning').textContent = 'Сохранённая колода недоступна. Загружен пример.'; }

function persist(next) {
  const json = encode(next);
  cards = next;
  try {
    localStorage.setItem(key,json);
    $('warning').textContent = '';
  } catch { $('warning').textContent = 'Прогресс не сохранён. Экспортируйте колоду до закрытия вкладки.'; }
}

function dueLabel(entry) {
  if (!entry.due) return 'Новая';
  if (entry.due <= Date.now()) return 'Пора повторить';
  return new Intl.DateTimeFormat('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(entry.due);
}

function topics() {
  const fallback = $('filter').value;
  $('filter').replaceChildren(new Option('Все темы',''));
  $('topics').replaceChildren();
  const tags = new Set(cards.map(entry=>entry.topic));
  for (const tag of tags) {
    $('filter').add(new Option(tag,tag));
    $('topics').append(new Option(tag,tag));
  }
  if (tags.has(fallback)) $('filter').value = fallback;
}

function library() {
  $('number').textContent = cards.length;
  const query = $('search').value.trim().toLowerCase();
  $('library').replaceChildren();
  cards.forEach((entry,i) => {
    if (![entry.question,entry.answer,entry.topic].some(text => text.toLowerCase().includes(query))) return;
    const row = document.createElement('button');
    row.className = 'entry';
    row.textContent = entry.question;
    row.title = 'Изменить карточку';
    const small = document.createElement('small');
    small.textContent = entry.topic + ' · ' + dueLabel(entry);
    row.append(small);
    row.onclick = () => edit(i);
    $('library').append(row);
  });
  if (!$('library').childElementCount) $('library').textContent = cards.length ? 'Нет совпадений.' : 'Здесь появятся карточки.';
}

function render() {
  clearTimeout(timer);
  revealed = false;
  const filter = $('filter').value;
  const selection = cards.filter(entry=>!filter || entry.topic === filter);
  const now = Date.now();
  const waiting = queue(cards,filter,now);
  active = waiting[0]?.index ?? -1;
  const current = cards[active];
  $('total').textContent = selection.length;
  $('ready').textContent = waiting.length;
  $('ratings').hidden = true;
  $('answer').hidden = true;
  $('answer').textContent = '';
  $('reveal').hidden = !current;
  $('undo').disabled = !undo;
  $('face').classList.remove('open');
  $('tag').textContent = current?.topic ?? '';
  $('side').textContent = current ? 'Вопрос' : '';
  $('question').textContent = current?.question ?? (cards.length ? 'На сегодня всё?' : 'Создайте первую карточку');
  $('hint').textContent = current ? 'Ответьте по памяти и откройте обратную сторону.' : 'Выберите другую тему или добавьте карточки.';
  const upcoming = selection.filter(e=>e.due>now).sort((a,b)=>a.due-b.due)[0];
  if (!current && upcoming) {
    $('question').textContent = 'Подход завершён';
    $('answer').textContent = 'Следующая карточка · ' + dueLabel(upcoming);
    $('answer').hidden = false;
  }
  if (upcoming) {
    timer = setTimeout(() => { if (!revealed) render(); },Math.min(2147483647,Math.max(50,upcoming.due - Date.now() + 20)));
  }
  library();
}

function reveal() {
  const entry = cards[active];
  if (!entry || revealed) return;
  revealed = true;
  $('face').classList.add('open');
  $('side').textContent = 'Ответ';
  $('answer').textContent = entry.answer;
  $('answer').hidden = $('ratings').hidden = false;
  $('reveal').hidden = true;
  for (const button of $('ratings').children) {
    const days = nextInterval(entry.interval,button.dataset.grade);
    button.querySelector('small').textContent = days ? days + ' дн.' : '5 мин';
  }
  $('hint').textContent = 'Оцените ответ кнопкой или клавишами 1–4.';
}

function rate(grade) {
  if (!revealed || active < 0) return;
  const next = [...cards];
  try {
    next[active] = review(cards[active],grade,Date.now());
    const previous = cards[active];
    persist(next);
    undo = {index:active,entry:previous};
    render();
  } catch (error) { $('warning').textContent = error.message; }
}

function edit(index) {
  editing = index;
  const entry = cards[index];
  $('caption').textContent = entry ? 'Изменить карточку' : 'Новая карточка';
  $('topic').value = entry?.topic ?? ($('filter').value || 'Общее');
  $('q').value = entry?.question ?? '';
  $('a').value = entry?.answer ?? '';
  $('problem').textContent = '';
  $('remove').hidden = !entry;
  $('editor').showModal();
}

function replace(next) {
  persist(next);
  undo = null;
  $('search').value = '';
  $('filter').value = '';
  topics();
  render();
}

$('reveal').onclick = reveal;
for (const button of $('ratings').children) button.onclick = () => rate(button.dataset.grade);
$('undo').onclick = () => {
  if (!undo) return;
  const next = [...cards];
  next[undo.index] = undo.entry;
  persist(next);
  undo = null;
  render();
};
$('filter').onchange = () => { undo = null; render(); };
$('search').oninput = library;
$('new').onclick = () => edit(-1);
$('close').onclick = () => $('editor').close();
document.querySelector('form').onsubmit = event => {
  event.preventDefault();
  try {
    const next = [...cards];
    const row = card({topic:$('topic').value,question:$('q').value,answer:$('a').value});
    next[editing < 0 ? next.length : editing] = row;
    replace(next);
    $('editor').close();
  } catch (error) { $('problem').textContent = error.message; }
};
$('remove').onclick = () => {
  if (!confirm('Удалить карточку и историю её повторений?')) return;
  replace(cards.filter((_,i)=>i!==editing));
  $('editor').close();
};
$('clear').onclick = () => { if (confirm('Удалить все карточки и прогресс?')) replace([]); };
$('demo').onclick = () => { if (confirm('Заменить всю колоду примером?')) replace(structuredClone(examples)); };
$('reset').onclick = () => {
  if (!confirm('Сбросить прогресс всех тем и вернуть все карточки в очередь?')) return;
  replace(cards.map(entry=>card({...entry,seen:0,interval:0,due:0})));
};
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  $('file').value = '';
  try {
    if (file.size > limit) throw Error('Максимальный размер файла 2 МиБ.');
    const incoming = decode(await file.text());
    if (confirm('Заменить колоду и прогресс? Карточек в файле — ' + incoming.length + '.')) replace(incoming);
  } catch (error) { $('warning').textContent = error.message; }
};
$('export').onclick = () => {
  const link = document.createElement('a');
  link.download = 'memory-deck.json';
  link.href = URL.createObjectURL(new Blob([encode(cards)],{type:'application/json'}));
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
};
document.onkeydown = event => {
  if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || $('editor').open ||
      event.target.matches('textarea,input,select')) return;
  if (event.code === 'Space' && !event.target.matches('button')) {
    event.preventDefault();
    reveal();
  }
  if (['1','2','3','4'].includes(event.key)) rate(grades[Number(event.key)-1]);
};
topics();
render();

/* DiscoWheel games: guess the album, 10-question blitz, survival. Uses only tracks on the wheel. */
(function () {
  'use strict';
  const KEY = 'discowheel_records';
  const t = (ru, en) => (window.dwLang && window.dwLang() === 'en' ? en : ru);
  const rnd = (list) => list[Math.floor(Math.random() * list.length)];
  const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
  const uniq = (list) => [...new Set(list.filter(Boolean))];
  const titleOf = (x) => x.cleanTitle || x.displayTitle || x.title || '';
  const artistOf = (x) => x.fullArtists || x.artist || '';
  const albumOf = (x) => (/^(Одиночные треки|Список треков|Сингл|Genius|Apple Music)?$/.test(x.albumTitle || '') ? '' : x.albumTitle);
  const yearOf = (x) => String(x.releaseYear || '').slice(0, 4);

  const readRecords = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } };
  function saveRecord(mode, value) {
    const records = readRecords();
    if (value <= (records[mode] || 0)) return false;
    records[mode] = value;
    try { localStorage.setItem(KEY, JSON.stringify(records)); } catch (_) {}
    return true;
  }

  const KINDS = [
    { get: artistOf, ask: (x) => t(`Кто исполняет «${titleOf(x)}»?`, `Who performs “${titleOf(x)}”?`) },
    { get: albumOf, ask: (x) => t(`С какого релиза «${titleOf(x)}»?`, `Which release is “${titleOf(x)}” from?`) },
    { get: yearOf, ask: (x) => t(`В каком году вышел «${titleOf(x)}»?`, `What year was “${titleOf(x)}” released?`) },
    { get: titleOf, ask: (x) => t(`Какая из этих песен у ${artistOf(x)}?`, `Which of these songs is by ${artistOf(x)}?`), not: artistOf }
  ];

  // A question needs one right answer and at least one wrong one from the wheel.
  function makeQuestion(tracks, used) {
    for (const track of shuffle(tracks)) {
      for (const kind of shuffle(KINDS)) {
        const right = kind.get(track);
        const id = KINDS.indexOf(kind) + '|' + titleOf(track) + '|' + artistOf(track);
        if (!right || used.has(id)) continue;
        const others = kind.not ? tracks.filter((x) => kind.not(x) !== kind.not(track)) : tracks;
        const wrong = shuffle(uniq(others.map(kind.get)).filter((v) => v !== right)).slice(0, 3);
        if (!wrong.length) continue;
        used.add(id);
        return { text: kind.ask(track), right, options: shuffle([right, ...wrong]) };
      }
    }
    return null;
  }

  function albums(tracks) {
    const map = new Map();
    tracks.forEach((x) => {
      const name = albumOf(x);
      if (name && x.coverUrl && !map.has(name)) map.set(name, { name, artist: x.artist || artistOf(x), cover: x.coverUrl, year: yearOf(x) });
    });
    return [...map.values()];
  }

  const CSS = `
  #dwg{position:fixed;inset:0;z-index:60;background:rgba(5,7,11,.95);display:flex;justify-content:center;overflow:auto;padding:16px;color:#f8fafc}
  #dwg[hidden]{display:none}
  #dwg .box{width:100%;max-width:440px;margin:auto 0;background:#161a23;border:1px solid #2a3040;border-radius:18px;padding:18px}
  #dwg button{display:block;width:100%;margin-top:8px;background:#242a38;color:#f8fafc;border:2px solid transparent;border-radius:10px;padding:12px;font-weight:700;text-align:left;cursor:pointer}
  #dwg button.ok{border-color:#1db954}#dwg button.bad{border-color:#fb7185}
  #dwg button.x{width:auto;float:right;margin:0}
  #dwg img{display:block;width:200px;height:200px;object-fit:cover;border-radius:12px;margin:10px auto}
  #dwg p{color:#94a3b8;margin:8px 0}`;

  let ui, body, session = 0, timer = null;
  function node(tag, text, props) { return Object.assign(document.createElement(tag), { textContent: text || '' }, props); }
  function add(tag, text, props) { return body.appendChild(node(tag, text, props)); }
  function stopTimer() { clearInterval(timer); timer = null; }

  function build() {
    document.head.appendChild(node('style', CSS));
    ui = node('div', '', { id: 'dwg', hidden: true });
    ui.setAttribute('role', 'dialog');
    ui.setAttribute('aria-modal', 'true');
    const box = ui.appendChild(node('div', '', { className: 'box' }));
    box.appendChild(node('button', '✕', { id: 'dwg-close', type: 'button', className: 'x', onclick: close }));
    body = box.appendChild(node('div'));
    ui.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
    document.body.appendChild(ui);
  }

  function clear(title) { stopTimer(); session++; body.textContent = ''; add('h3', title); }
  function close() { stopTimer(); session++; ui.hidden = true; document.getElementById('games-open-btn').focus(); }

  function menu() {
    clear(t('Музыкальные игры', 'Music games'));
    const tracks = getAllActiveTracks();
    const records = readRecords();
    const entry = (id, label, enabled, start, hint) => {
      add('button', label + (records[id] ? ' · 🏆 ' + records[id] : ''), { type: 'button', id: 'dwg-' + id, disabled: !enabled, onclick: start });
      if (!enabled) add('p', hint);
    };
    const canAsk = !!makeQuestion(tracks, new Set());
    const need = t('Нужно больше разных треков на колесе.', 'Add more different tracks to the wheel.');
    entry('album', t('🎨 Угадай альбом', '🎨 Guess the album'), albums(tracks).length >= 2, () => albumGame(tracks), t('Нужно минимум 2 альбома с обложками.', 'At least 2 albums with covers are needed.'));
    entry('blitz', t('⚡ Блиц: 10 вопросов', '⚡ Blitz: 10 questions'), canAsk, () => quizRun('blitz', tracks), need);
    entry('survival', t('💀 На выбывание', '💀 Survival'), canAsk, () => quizRun('survival', tracks), need);
  }

  function result(mode, value, lines) {
    clear(t('Результат: ', 'Result: ') + value);
    if (saveRecord(mode, value)) add('p', t('🏆 Новый рекорд!', '🏆 New record!'));
    lines.forEach((line) => add('p', line));
    add('button', t('Ещё игры', 'More games'), { type: 'button', onclick: menu }).focus();
  }

  function mark(buttons, chosen, right) {
    buttons.forEach((b) => { b.disabled = true; if (b.value === right) b.className = 'ok'; else if (b.value === chosen) b.className = 'bad'; });
  }

  function quizRun(mode, tracks) {
    const used = new Set();
    let n = 0, score = 0, correct = 0, spent = 0;
    const ask = () => {
      const q = (mode === 'blitz' && n >= 10) ? null : makeQuestion(tracks, used);
      const summary = () => result(mode, mode === 'blitz' ? score : correct, [
        t('Правильных: ', 'Correct: ') + correct + '/' + n,
        t('Среднее время ответа: ', 'Average answer time: ') + (n ? (spent / n).toFixed(1) : 0) + t(' сек', ' s')
      ]);
      if (!q) { summary(); return; }
      n++;
      // survival gets harder: less time every round
      const limit = mode === 'blitz' ? 15 : Math.max(5, 16 - n);
      clear((mode === 'blitz' ? '⚡ ' + n + '/10' : t('💀 Раунд ', '💀 Round ') + n));
      const clock = add('p', '⏱ ' + limit);
      add('h4', q.text);
      const started = Date.now(), mine = session;
      const answer = (value) => {
        if (mine !== session || !timer) return;
        stopTimer();
        const took = Math.min(limit, (Date.now() - started) / 1000);
        const ok = value === q.right;
        spent += took;
        if (ok) { correct++; score += 100 + Math.round((limit - took) * 5); }
        mark(buttons, value, q.right);
        clock.textContent = ok ? t('Верно!', 'Correct!') : t('Неверно', 'Wrong');
        const last = mode === 'survival' && !ok;
        add('button', last ? t('Итог', 'See result') : t('Дальше', 'Next'), { type: 'button', id: 'dwg-next', onclick: last ? summary : ask }).focus();
      };
      const buttons = q.options.map((o) => add('button', o, { type: 'button', value: o, className: '', onclick: () => answer(o) }));
      timer = setInterval(() => {
        const left = Math.ceil(limit - (Date.now() - started) / 1000);
        clock.textContent = '⏱ ' + Math.max(0, left);
        if (left <= 0) answer(null);
      }, 250);
    };
    ask();
  }

  function albumGame(tracks) {
    const all = albums(tracks);
    const queue = shuffle(all).slice(0, 10);
    const total = queue.length;
    let score = 0, correct = 0;
    const ask = () => {
      const album = queue.shift();
      if (!album) { result('album', score, [t('Угадано альбомов: ', 'Albums guessed: ') + correct + '/' + total]); return; }
      clear(t('🎨 Угадай альбом · очки: ', '🎨 Guess the album · score: ') + score);
      const label = (a) => a.artist + ' — ' + a.name;
      const right = label(album);
      const options = shuffle([right, ...shuffle(all.filter((a) => a !== album)).slice(0, 5).map(label)]);
      const image = add('img', '', { src: album.cover, alt: t('Обложка', 'Cover') });
      image.style.filter = 'blur(14px)';
      let tries = 3, hints = 0;
      const info = add('p', t('Попыток: ', 'Attempts: ') + tries);
      const hint = add('button', t('Подсказка', 'Hint'), { type: 'button', id: 'dwg-hint' });
      hint.onclick = () => {
        hints++;
        image.style.filter = hints === 1 ? 'blur(6px)' : 'none';
        if (hints === 2) { info.textContent = t('Исполнитель: ', 'Artist: ') + album.artist + (album.year ? ' · ' + album.year : ''); hint.disabled = true; }
      };
      const done = (won) => {
        image.style.filter = 'none';
        hint.disabled = true;
        if (won) { correct++; score += Math.max(20, 100 - hints * 25 - (3 - tries) * 20); }
        info.textContent = (won ? t('Верно: ', 'Correct: ') : t('Это был: ', 'It was: ')) + right;
        add('button', t('Дальше', 'Next'), { type: 'button', id: 'dwg-next', onclick: ask }).focus();
      };
      const buttons = options.map((o) => add('button', o, { type: 'button', value: o, className: 'opt' }));
      buttons.forEach((b) => {
        b.onclick = () => {
          if (b.value === right) { mark(buttons, b.value, right); done(true); return; }
          b.disabled = true; b.className = 'bad'; tries--;
          if (tries) info.textContent = t('Мимо. Попыток: ', 'Wrong. Attempts: ') + tries;
          else { mark(buttons, b.value, right); done(false); }
        };
      });
    };
    ask();
  }

  const button = document.getElementById('games-open-btn');
  if (button) {
    button.addEventListener('click', () => { if (!ui) build(); ui.hidden = false; menu(); });
    const label = () => { button.textContent = t('🎮 Игры: альбом, блиц, выбывание', '🎮 Games: album, blitz, survival'); };
    document.addEventListener('dw:langchange', label);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', label); else label();
  }
})();

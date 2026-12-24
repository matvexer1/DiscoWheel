/* DiscoWheel quiz: guess a track from the wheel by a short audio clip. */
(function () {
  'use strict';
  const CLIPS = [2, 5, 10, 30];          // seconds unlocked per step
  const POINTS = [100, 70, 45, 25];
  const t = (ru, en) => (window.dwLang && window.dwLang() === 'en' ? en : ru);

  const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е')
    .replace(/[([](feat|ft|with|prod)\.?[^)\]]*[)\]]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const titleOf = (tr) => tr.cleanTitle || tr.displayTitle || tr.title || '';
  const artistOf = (tr) => tr.fullArtists || tr.artist || '';

  let ui, pool = [], queue = [], current = null, step = 0, score = 0, streak = 0;
  let audio = new Audio(), stopTimer = null, matches = [], active = -1, round = 0, done = false;

  const CSS = `
  #dwq{position:fixed;inset:0;z-index:60;background:rgba(5,7,11,.94);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:16px;color:#f8fafc}
  #dwq[hidden]{display:none}
  #dwq .box{width:100%;max-width:440px;background:#161a23;border:1px solid #2a3040;border-radius:18px;padding:18px;margin:auto 0}
  #dwq .row{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}
  #dwq button{background:#242a38;color:#f8fafc;border:0;border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer}
  #dwq button.main{background:#ffff64;color:#000}
  #dwq button:disabled{opacity:.4;cursor:default}
  #dwq input{width:100%;box-sizing:border-box;background:#0d0f14;color:#fff;border:1px solid #3a4254;border-radius:10px;padding:12px;font-size:16px}
  #dwq ul{list-style:none;margin:4px 0 0;padding:4px;background:#0d0f14;border:1px solid #2a3040;border-radius:10px;max-height:210px;overflow:auto}
  #dwq ul:empty{display:none}
  #dwq li{padding:8px 10px;border-radius:8px;cursor:pointer}
  #dwq li[aria-selected="true"],#dwq li:hover{background:#242a38}
  #dwq li small,#dwq .muted{color:#94a3b8}
  #dwq li small{display:block}
  #dwq mark{background:none;color:#ffff64;font-weight:800}
  #dwq .hints{min-height:22px;margin:10px 0;line-height:1.6}
  #dwq img{width:96px;height:96px;border-radius:12px;object-fit:cover}`;

  function build() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    ui = document.createElement('div');
    ui.id = 'dwq';
    ui.hidden = true;
    ui.setAttribute('role', 'dialog');
    ui.setAttribute('aria-modal', 'true');
    ui.innerHTML = `<div class="box">
      <div class="row"><b id="dwq-score"></b><button id="dwq-close" type="button">✕</button></div>
      <select id="dwq-level"></select><p id="dwq-status" class="muted" aria-live="polite"></p>
      <div class="row"><button id="dwq-play" type="button" class="main"></button><button id="dwq-more" type="button"></button></div>
      <div id="dwq-hints" class="hints"></div>
      <div id="dwq-guess"><input id="dwq-input" autocomplete="off" role="combobox" aria-controls="dwq-list">
        <ul id="dwq-list" role="listbox"></ul></div>
      <div id="dwq-result" aria-live="polite"></div>
      <div class="row" style="margin-top:12px"><button id="dwq-give" type="button"></button><button id="dwq-next" type="button" class="main"></button></div>
    </div>`;
    document.body.appendChild(ui);
    [[2, 'Легко: от 10 сек', 'Easy: from 10 s'], [1, 'Нормально: от 5 сек', 'Normal: from 5 s'], [0, 'Сложно: от 2 сек', 'Hard: from 2 s']]
      .forEach(([value, ru, en]) => el('level').add(new Option(t(ru, en), value)));
    el('level').value = '1';
    el('level').onchange = () => { if (current && !done) { step = Number(el('level').value); render(); play(); } };
    el('close').onclick = close;
    el('play').onclick = play;
    el('more').onclick = more;
    el('give').onclick = () => finish(false);
    el('next').onclick = next;
    el('input').oninput = suggest;
    el('input').onkeydown = onKey;
    // keep the page's own shortcuts (Space = spin) away from the quiz
    ui.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
  }
  const el = (name) => ui.querySelector('#dwq-' + name);

  function collectPool() {
    const seen = new Set();
    return getAllActiveTracks().filter((tr) => {
      const key = norm(titleOf(tr)) + '|' + norm(artistOf(tr));
      if (!norm(titleOf(tr)) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function open() {
    if (!ui) build();
    pool = collectPool();
    if (pool.length < 2) {
      alert(t('Добавьте на колесо минимум 2 разных трека.', 'Add at least 2 different tracks to the wheel.'));
      return;
    }
    queue = pool.slice().sort(() => Math.random() - 0.5);
    score = streak = 0;
    ui.hidden = false;
    next();
  }

  function close() {
    round++;
    stop();
    ui.hidden = true;
    document.getElementById('quiz-open-btn').focus();
  }

  function stop() { clearTimeout(stopTimer); audio.pause(); }

  async function next() {
    stop();
    const mine = ++round;
    current = null; step = Number(el('level').value); done = false;
    el('input').value = ''; el('list').innerHTML = ''; el('result').innerHTML = '';
    el('guess').hidden = false;
    el('input').placeholder = t('Начни писать название…', 'Start typing the title…');
    el('give').textContent = t('Сдаюсь', 'Give up');
    el('next').textContent = t('Следующий', 'Next');
    el('next').hidden = true; el('give').hidden = false;
    el('status').textContent = t('Ищем отрывок…', 'Loading a clip…');
    render();
    // skip tracks that have no preview
    for (let tries = 0; queue.length && tries < 8; tries++) {
      const candidate = queue.shift();
      let url = '';
      try { url = await resolvePreviewUrlForTrack(candidate); } catch (_) {}
      if (mine !== round) return;
      if (url) {
        current = candidate;
        audio = new Audio(url);
        el('status').textContent = t('Что это за трек?', 'What track is this?');
        render();
        el('input').focus();
        play();
        return;
      }
    }
    el('status').textContent = queue.length
      ? t('Не нашли превью. Нажми «Следующий».', 'No preview found. Press “Next”.')
      : t('Треки с превью закончились. Итог: ', 'No more tracks with previews. Total: ') + score;
    el('give').hidden = true;
    el('next').hidden = !queue.length;
  }

  function render() {
    el('score').textContent = t('Очки: ', 'Score: ') + score + ' · 🔥 ' + streak;
    el('play').textContent = '▶ ' + CLIPS[step] + t(' сек', ' s');
    el('more').textContent = t('Подсказка', 'Hint') + (step < CLIPS.length - 1 ? '' : ' ✓');
    el('play').disabled = !current;
    el('more').disabled = !current || done || step >= CLIPS.length - 1;
    el('give').disabled = !current;
    const hints = [];
    if (current && step >= 1) hints.push(t('Исполнитель: ', 'Artist: ') + artistOf(current));
    if (current && step >= 2) hints.push(t('Альбом: ', 'Album: ') + (current.albumTitle || current.blockName || '—'));
    if (current && step >= 3) hints.push(t('Название: ', 'Title: ') + titleOf(current).replace(/(?<=[\p{L}\p{N}])[\p{L}\p{N}]/gu, '•'));
    el('hints').textContent = '';
    hints.forEach((h) => el('hints').appendChild(Object.assign(document.createElement('div'), { textContent: h })));
  }

  function play() {
    if (!current) return;
    stop();
    audio.currentTime = 0;
    audio.play().then(() => {
      if (!done) stopTimer = setTimeout(() => audio.pause(), CLIPS[step] * 1000);
    }).catch(() => {});
  }

  function more() { if (step < CLIPS.length - 1) { step++; render(); play(); el('input').focus(); } }

  // Suggestions come only from the tracks that are on the wheel.
  function suggest() {
    const q = norm(el('input').value);
    matches = !q || done ? [] : pool
      .map((tr) => { const n = norm(titleOf(tr)); return { tr, rank: n.startsWith(q) ? 0 : (' ' + n).includes(' ' + q) ? 1 : n.includes(q) ? 2 : 9 }; })
      .filter((m) => m.rank < 9)
      .sort((a, b) => a.rank - b.rank || titleOf(a.tr).localeCompare(titleOf(b.tr)))
      .slice(0, 8).map((m) => m.tr);
    active = matches.length ? 0 : -1;
    drawList();
  }

  function highlight(node, text, query) {
    const i = text.toLowerCase().indexOf(query.toLowerCase());
    if (i < 0 || !query) { node.textContent = text; return; }
    node.append(text.slice(0, i), Object.assign(document.createElement('mark'), { textContent: text.slice(i, i + query.length) }), text.slice(i + query.length));
  }

  function drawList() {
    const list = el('list');
    list.innerHTML = '';
    matches.forEach((tr, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === active));
      const name = document.createElement('span');
      highlight(name, titleOf(tr), el('input').value.trim());
      li.append(name, Object.assign(document.createElement('small'), { textContent: artistOf(tr) }));
      li.onclick = () => answer(tr);
      list.appendChild(li);
    });
    if (list.children[active]) list.children[active].scrollIntoView({ block: 'nearest' });
  }

  function onKey(e) {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && matches.length) {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
      drawList();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (matches[active]) answer(matches[active]);
    }
  }

  function answer(choice) {
    if (!current || done) return;
    if (norm(titleOf(choice)) === norm(titleOf(current))) { finish(true); return; }
    el('result').textContent = t('Мимо: ', 'Not it: ') + titleOf(choice);
    el('input').value = ''; matches = []; drawList();
    if (step < CLIPS.length - 1) more(); else finish(false);
  }

  function finish(won) {
    if (!current || done) return;
    done = true;
    if (won) { score += POINTS[step]; streak++; } else streak = 0;
    matches = []; drawList();
    el('guess').hidden = true; el('give').hidden = true; el('next').hidden = !queue.length;
    el('status').textContent = won ? t('Угадал! +', 'Correct! +') + POINTS[step] : t('Правильный ответ:', 'The answer was:');
    render();
    const res = el('result');
    res.innerHTML = '';
    if (current.coverUrl) res.appendChild(Object.assign(document.createElement('img'), { src: current.coverUrl, alt: '' }));
    res.appendChild(Object.assign(document.createElement('h3'), { textContent: artistOf(current) + ' — ' + titleOf(current) }));
    if (!queue.length) res.append(t('Это был последний трек. Итог: ', 'That was the last track. Total: ') + score);
    clearTimeout(stopTimer);
    audio.play().catch(() => {});
    (queue.length ? el('next') : el('close')).focus();
  }

  const button = document.getElementById('quiz-open-btn');
  if (button) {
    button.addEventListener('click', open);
    const label = () => { button.textContent = '🎧 ' + t('Викторина: угадай трек', 'Quiz: guess the track'); };
    document.addEventListener('dw:langchange', label);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', label); else label();
  }
})();

/* DiscoWheel quiz mode. Loaded before the main app script; app functions are resolved when the user starts a round. */
const quizAudio = document.getElementById('quiz-audio');
const QUIZ_CLIP_SECONDS = 8;
let quizStopTimer = null;
let quizSessionId = 0;
let quizState = { deck: [], index: 0, currentTrack: null, score: 0, round: 0, hintsUsed: 0, completed: false, clipStart: 0, clipUrl: '' };

function normalizeQuizAnswer(value) {
  return normalizeTitleKey(String(value || '').replace(/[’']/g, "'"));
}
function shuffleQuizTracks(tracks) {
  const copy = [...tracks];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function stopQuizSnippet() {
  if (quizStopTimer) clearTimeout(quizStopTimer);
  quizStopTimer = null;
  quizAudio.pause();
  const playBtn = document.getElementById('quiz-play-btn');
  if (playBtn) playBtn.textContent = '▶ Слушать фрагмент';
}
function hideQuizSuggestions() {
  const list = document.getElementById('quiz-suggestions');
  if (!list) return;
  list.classList.add('hidden');
  list.innerHTML = '';
  document.getElementById('quiz-answer-input')?.setAttribute('aria-expanded', 'false');
}
function resetQuizSession() {
  quizSessionId += 1;
  stopQuizSnippet();
  quizAudio.removeAttribute('src');
  quizAudio.load();
  quizState = { deck: [], index: 0, currentTrack: null, score: 0, round: 0, hintsUsed: 0, completed: false, clipStart: 0, clipUrl: '' };
  document.getElementById('quiz-score').textContent = '0';
  document.getElementById('quiz-idle').classList.remove('hidden');
  document.getElementById('quiz-loading').classList.add('hidden');
  document.getElementById('quiz-round').classList.add('hidden');
  document.getElementById('quiz-finished').classList.add('hidden');
  document.getElementById('quiz-pool-count').textContent = 'Треки берутся из текущего колеса: ' + getAllActiveTracks().length;
  document.getElementById('quiz-answer-input').value = '';
  hideQuizSuggestions();
}
function updateQuizModeVisibility() {
  const active = appState.gameMode === 'quiz';
  document.getElementById('quiz-panel').classList.toggle('hidden', !active);
  document.getElementById('dw-wheel-wrapper').classList.toggle('hidden', active);
  document.getElementById('dw-pointer-status').classList.toggle('hidden', active);
  document.getElementById('dw-spin-actions').classList.toggle('hidden', active);
  document.getElementById('dw-history-panel').classList.toggle('hidden', active);
  if (active) document.getElementById('quiz-pool-count').textContent =
    'Треки берутся из текущего колеса: ' + getAllActiveTracks().length;
}
function renderQuizSuggestions() {
  const input = document.getElementById('quiz-answer-input');
  const list = document.getElementById('quiz-suggestions');
  const query = normalizeQuizAnswer(input.value);
  if (!query || quizState.completed) return hideQuizSuggestions();
  // Suggestions come only from active tracks already present in this wheel.
  const seen = new Set();
  const matches = getAllActiveTracks().filter(track => {
    const title = normalizeQuizAnswer(track.cleanTitle || track.displayTitle);
    const key = title + '|' + normalizeQuizAnswer(track.primaryArtist || track.fullArtists);
    if (!title.startsWith(query) || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 8);
  if (!matches.length) return hideQuizSuggestions();
  list.innerHTML = matches.map((track, index) => `
    <button type="button" role="option" aria-selected="false" data-quiz-suggestion="${index}" class="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-violet-400/10 border-b border-white/5 last:border-0">
      <span class="w-8 h-8 rounded-lg bg-[#252b3a] overflow-hidden shrink-0 flex items-center justify-center text-sm">${track.coverUrl ? `<img src="${escapeHtml(track.coverUrl)}" alt="" class="w-full h-full object-cover">` : '♪'}</span>
      <span class="min-w-0 flex-1"><span class="block text-xs font-extrabold text-white truncate">${escapeHtml(track.displayTitle || track.cleanTitle)}</span><span class="block text-[10px] text-slate-400 truncate">${escapeHtml(track.fullArtists || '')}</span></span>
    </button>`).join('');
  list._matches = matches;
  list.classList.remove('hidden');
  input.setAttribute('aria-expanded', 'true');
}
function acceptQuizSuggestion(index) {
  const track = document.getElementById('quiz-suggestions')._matches?.[index];
  if (!track) return;
  const input = document.getElementById('quiz-answer-input');
  input.value = track.cleanTitle || track.displayTitle;
  hideQuizSuggestions();
  input.focus();
}
function renderQuizHints() {
  const wrap = document.getElementById('quiz-hints');
  const track = quizState.currentTrack;
  const count = quizState.hintsUsed;
  document.getElementById('quiz-hint-count').textContent = count + '/3';
  document.getElementById('quiz-hint-btn').disabled = count >= 3;
  if (!count || !track) { wrap.classList.add('hidden'); return; }
  const hints = [];
  if (count >= 1) hints.push('<div>🎤 Исполнитель: <strong>' + escapeHtml(track.primaryArtist || track.fullArtists || 'Неизвестен') + '</strong></div>');
  if (count >= 2) hints.push('<div>💿 Релиз: <strong>' + escapeHtml((track.albumTitle || 'альбом неизвестен') + (track.releaseYear ? ' · ' + track.releaseYear : '')) + '</strong></div>');
  if (count >= 3) {
    let revealed = 0;
    const mask = Array.from(String(track.cleanTitle || track.displayTitle || '')).map(char => {
      if (!/[\p{L}\p{N}]/u.test(char)) return char;
      if (revealed++ < 2) return char;
      return '＿';
    }).join('');
    hints.push('<div>🔎 Начало названия: <strong>' + escapeHtml(mask) + '</strong></div>');
  }
  wrap.innerHTML = hints.join('');
  wrap.classList.remove('hidden');
}
function completeQuizRound(correct, reveal = false) {
  if (!quizState.currentTrack || quizState.completed) return;
  stopQuizSnippet();
  quizState.completed = true;
  hideQuizSuggestions();
  const track = quizState.currentTrack;
  const points = correct ? Math.max(20, 100 - quizState.hintsUsed * 20) : 0;
  quizState.score += points;
  document.getElementById('quiz-score').textContent = String(quizState.score);
  document.getElementById('quiz-answer-input').disabled = true;
  document.getElementById('quiz-submit-btn').disabled = true;
  document.getElementById('quiz-hint-btn').disabled = true;
  document.getElementById('quiz-reveal-btn').disabled = true;
  document.getElementById('quiz-next-btn').classList.remove('hidden');
  const feedback = document.getElementById('quiz-feedback');
  feedback.className = correct
    ? 'rounded-xl border border-emerald-300/25 bg-emerald-300/10 p-3 text-sm text-emerald-100'
    : 'rounded-xl border border-amber-300/25 bg-amber-300/10 p-3 text-sm text-amber-100';
  feedback.innerHTML = correct
    ? '✓ Верно! <strong>+' + points + ' очков</strong><div class="mt-1 text-xs opacity-80">' + escapeHtml(track.displayTitle || track.cleanTitle) + ' — ' + escapeHtml(track.fullArtists || '') + '</div>'
    : (reveal ? 'Ответ: ' : 'Почти! Правильный ответ: ') + '<strong>' + escapeHtml(track.cleanTitle || track.displayTitle) + '</strong><div class="mt-1 text-xs opacity-80">' + escapeHtml(track.fullArtists || '') + '</div>';
  feedback.classList.remove('hidden');
  if (track.coverUrl) {
    document.getElementById('quiz-cover').src = track.coverUrl;
    document.getElementById('quiz-cover').classList.remove('hidden');
    document.getElementById('quiz-cover-placeholder').classList.add('hidden');
  }
}
function submitQuizAnswer() {
  if (!quizState.currentTrack || quizState.completed) return;
  const value = normalizeQuizAnswer(document.getElementById('quiz-answer-input').value);
  const feedback = document.getElementById('quiz-feedback');
  if (!value) {
    feedback.textContent = 'Введи название песни.';
    feedback.className = 'rounded-xl border border-amber-300/25 bg-amber-300/10 p-3 text-sm text-amber-100';
    feedback.classList.remove('hidden');
    return;
  }
  const target = normalizeQuizAnswer(quizState.currentTrack.cleanTitle || quizState.currentTrack.displayTitle);
  const alternate = normalizeQuizAnswer(quizState.currentTrack.displayTitle);
  if (value === target || value === alternate) completeQuizRound(true);
  else {
    feedback.textContent = 'Не совпало. Попробуй ещё или открой подсказку.';
    feedback.className = 'rounded-xl border border-amber-300/25 bg-amber-300/10 p-3 text-sm text-amber-100';
    feedback.classList.remove('hidden');
  }
}
async function prepareQuizRound(sessionId = quizSessionId) {
  stopQuizSnippet();
  hideQuizSuggestions();
  document.getElementById('quiz-round').classList.add('hidden');
  document.getElementById('quiz-loading').classList.remove('hidden');
  document.getElementById('quiz-loading-text').textContent = 'Подбираем следующий фрагмент...';
  document.getElementById('quiz-idle').classList.add('hidden');
  document.getElementById('quiz-finished').classList.add('hidden');
  while (quizState.index < quizState.deck.length) {
    const candidate = quizState.deck[quizState.index++];
    const stored = appState.blocks.flatMap(block => block.tracks).find(track => track.uid === candidate.uid) || candidate;
    let url = '';
    try { url = await resolvePreviewUrlForTrack(stored); } catch (_) {}
    if (sessionId !== quizSessionId) return;
    if (!url || !isSafeApplePreviewUrl(url)) continue;
    quizAudio.src = url;
    quizAudio.load();
    const ready = await new Promise(resolve => {
      if (quizAudio.readyState >= 1 && Number.isFinite(quizAudio.duration)) return resolve(true);
      let done = false;
      const finish = value => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        quizAudio.removeEventListener('loadedmetadata', onReady);
        quizAudio.removeEventListener('error', onError);
        resolve(value);
      };
      const onReady = () => finish(true);
      const onError = () => finish(false);
      const timer = setTimeout(() => finish(false), 6000);
      quizAudio.addEventListener('loadedmetadata', onReady, { once: true });
      quizAudio.addEventListener('error', onError, { once: true });
    });
    if (sessionId !== quizSessionId) return;
    if (!ready || !Number.isFinite(quizAudio.duration) || quizAudio.duration < 3) continue;
    quizState.currentTrack = { ...candidate, ...stored, previewUrl: url };
    quizState.clipUrl = url;
    quizState.clipStart = Math.random() * Math.max(0, quizAudio.duration - QUIZ_CLIP_SECONDS);
    quizState.round += 1;
    quizState.hintsUsed = 0;
    quizState.completed = false;
    document.getElementById('quiz-round-label').textContent = 'Раунд ' + quizState.round;
    document.getElementById('quiz-progress-label').textContent = quizState.round + ' / ' + quizState.deck.length;
    document.getElementById('quiz-answer-input').value = '';
    document.getElementById('quiz-answer-input').disabled = false;
    document.getElementById('quiz-submit-btn').disabled = false;
    document.getElementById('quiz-hint-btn').disabled = false;
    document.getElementById('quiz-reveal-btn').disabled = false;
    document.getElementById('quiz-hint-count').textContent = '0/3';
    document.getElementById('quiz-hints').classList.add('hidden');
    document.getElementById('quiz-hints').innerHTML = '';
    document.getElementById('quiz-feedback').classList.add('hidden');
    document.getElementById('quiz-next-btn').classList.add('hidden');
    document.getElementById('quiz-cover').classList.add('hidden');
    document.getElementById('quiz-cover-placeholder').classList.remove('hidden');
    document.getElementById('quiz-play-btn').disabled = false;
    document.getElementById('quiz-replay-btn').disabled = false;
    document.getElementById('quiz-audio-status').textContent = 'Фрагмент готов · 8 секунд';
    document.getElementById('quiz-loading').classList.add('hidden');
    document.getElementById('quiz-round').classList.remove('hidden');
    return;
  }
  if (sessionId !== quizSessionId) return;
  document.getElementById('quiz-loading').classList.add('hidden');
  document.getElementById('quiz-round').classList.add('hidden');
  document.getElementById('quiz-finished').classList.remove('hidden');
  document.getElementById('quiz-final-score').textContent = quizState.round
    ? 'Итог: ' + quizState.score + ' очков · сыграно раундов: ' + quizState.round
    : 'В этом колесе не нашлось доступных аудиофрагментов.';
}
async function startQuizGame() {
  resetQuizSession();
  const sessionId = quizSessionId;
  const tracks = getAllActiveTracks();
  if (!tracks.length) { showToast('Сначала добавь активные треки на колесо.', true); return; }
  const unique = [];
  const seen = new Set();
  tracks.forEach(track => {
    const key = normalizeQuizAnswer(track.cleanTitle || track.displayTitle) + '|' + normalizeQuizAnswer(track.primaryArtist || track.fullArtists);
    if (!key || key === '|' || seen.has(key)) return;
    seen.add(key);
    unique.push(track);
  });
  const cached = unique.filter(track => track.previewVerified && isSafeApplePreviewUrl(track.previewUrl));
  const uncached = unique.filter(track => !cached.includes(track));
  quizState.deck = [...shuffleQuizTracks(cached), ...shuffleQuizTracks(uncached)];
  document.getElementById('quiz-pool-count').textContent = 'В игре: ' + unique.length + ' уникальных треков из текущего колеса.';
  await prepareQuizRound(sessionId);
}
function playQuizSnippet() {
  if (!quizState.currentTrack || quizState.completed) return;
  if (quizAudio.src !== quizState.clipUrl) quizAudio.src = quizState.clipUrl;
  try { quizAudio.currentTime = quizState.clipStart; } catch (_) {}
  const play = quizAudio.play();
  if (play && typeof play.catch === 'function') play.catch(() => {
    document.getElementById('quiz-audio-status').textContent = 'Не удалось запустить звук. Нажми ещё раз.';
  });
  document.getElementById('quiz-play-btn').textContent = '⏸ Остановить';
  document.getElementById('quiz-audio-status').textContent = 'Фрагмент играет...';
  if (quizStopTimer) clearTimeout(quizStopTimer);
  quizStopTimer = setTimeout(() => {
    stopQuizSnippet();
    document.getElementById('quiz-audio-status').textContent = 'Фрагмент закончился · можно переслушать';
  }, QUIZ_CLIP_SECONDS * 1000);
}
function startQuizFromCurrentWheel() {
  document.getElementById('quiz-pool-count').textContent = 'Треков в колесе: ' + getAllActiveTracks().length;
  startQuizGame().catch(error => {
    console.error('[DiscoWheel] Quiz start failed:', error);
    showToast('Не удалось запустить викторину. Попробуй ещё раз.', true);
  });
}
function bindQuizControls() {
  document.getElementById('quiz-start-btn').addEventListener('click', startQuizFromCurrentWheel);
  document.getElementById('quiz-restart-btn').addEventListener('click', startQuizFromCurrentWheel);
  document.getElementById('quiz-play-btn').addEventListener('click', () => {
    if (!quizAudio.paused) stopQuizSnippet();
    else playQuizSnippet();
  });
  document.getElementById('quiz-replay-btn').addEventListener('click', playQuizSnippet);
  document.getElementById('quiz-answer-form').addEventListener('submit', event => {
    event.preventDefault();
    submitQuizAnswer();
  });
  document.getElementById('quiz-answer-input').addEventListener('input', renderQuizSuggestions);
  document.getElementById('quiz-answer-input').addEventListener('keydown', event => {
    if (event.key === 'Escape') hideQuizSuggestions();
  });
  document.getElementById('quiz-suggestions').addEventListener('mousedown', event => event.preventDefault());
  document.getElementById('quiz-suggestions').addEventListener('click', event => {
    const button = event.target.closest('[data-quiz-suggestion]');
    if (button) acceptQuizSuggestion(Number(button.dataset.quizSuggestion));
  });
  document.getElementById('quiz-hint-btn').addEventListener('click', () => {
    if (quizState.completed || quizState.hintsUsed >= 3) return;
    quizState.hintsUsed += 1;
    renderQuizHints();
  });
  document.getElementById('quiz-reveal-btn').addEventListener('click', () => completeQuizRound(false, true));
  document.getElementById('quiz-next-btn').addEventListener('click', () => prepareQuizRound());
  quizAudio.addEventListener('ended', () => {
    stopQuizSnippet();
    document.getElementById('quiz-audio-status').textContent = 'Фрагмент закончился · можно переслушать';
  });
}

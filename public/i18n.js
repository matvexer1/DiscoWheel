/*
 * DiscoWheel interface translation layer (RU -> EN).
 *
 * The app is written in Russian. Instead of rewriting every string in the
 * 6000-line page, this file translates the rendered DOM at runtime:
 *   - exact phrases (EXACT),
 *   - phrases with dynamic parts written as {} (PATTERNS), and
 *   - Russian plural forms (FUNCS).
 * Russian stays the default. The choice is stored in localStorage and can be
 * forced with ?lang=en or ?lang=ru. Switching back to Russian restores the
 * original text, so nothing is lost.
 */
(function () {
  'use strict';

  var STORAGE_LANG_KEY = 'discowheel_lang';

  // ---------------------------------------------------------------- phrases
  var EXACT_LIST = [
    // header / hero
    ['СОБЕРИ. ПЕРЕМЕШАЙ. УГАДАЙ.', 'BUILD. SHUFFLE. GUESS.'],
    ['Поделиться', 'Share'],
    ['Твоя музыка.', 'Your music.'],
    ['Твои правила.', 'Your rules.'],
    ['Собери дискографии, смешай любимые релизы и доверь выбор колесу.', 'Collect discographies, mix your favorite releases and let the wheel decide.'],
    ['ТРЕКОВ В ПУЛЕ', 'TRACKS IN POOL'],
    ['ИГРОВЫХ РЕЖИМА', 'GAME MODES'],
    ['Викторина', 'Quiz'],
    ['Режим викторины', 'Quiz mode'],
    ['Угадай песню по фрагменту', 'Guess the song from a clip'],
    ['Вопросы только по активным трекам из твоего колеса.', 'Questions use only active tracks from your wheel.'],
    ['Проверь, насколько хорошо ты знаешь свою музыку', 'Test how well you know your music'],
    ['Слушай короткий отрывок, вводи название и открывай подсказки, если застрял.', 'Listen to a short clip, type the title and use hints if you get stuck.'],
    ['Начать викторину', 'Start quiz'],
    ['Треки берутся из текущего колеса.', 'Tracks are taken from the current wheel.'],
    ['Подбираем фрагмент...', 'Finding a clip...'],
    ['Подбираем следующий фрагмент...', 'Finding the next clip...'],
    ['УЗНАЙ ЭТОТ ТРЕК', 'GUESS THIS TRACK'],
    ['Фрагмент длится 8 секунд. Можно переслушать.', 'The clip lasts 8 seconds. You can replay it.'],
    ['▶ Слушать фрагмент', '▶ Play clip'],
    ['↻ Ещё раз', '↻ Replay'],
    ['Фрагмент готов · 8 секунд', 'Clip ready · 8 seconds'],
    ['Как называется песня?', 'What is the song called?'],
    ['Начни вводить название...', 'Start typing the title...'],
    ['Ответить', 'Submit'],
    ['💡 Подсказка', '💡 Hint'],
    ['Сдаться и показать ответ', 'Give up and reveal answer'],
    ['Следующий трек →', 'Next track →'],
    ['Колесо пройдено!', 'Wheel completed!'],
    ['Сыграть ещё раз', 'Play again'],
    ['Фрагмент закончился · можно переслушать', 'Clip ended · you can replay it'],
    ['Не удалось запустить звук. Нажми ещё раз.', 'Could not play audio. Tap again.'],
    ['Введи название песни.', 'Enter the song title.'],
    ['Не совпало. Попробуй ещё или открой подсказку.', 'Not quite. Try again or reveal a hint.'],
    ['✓ Верно!', '✓ Correct!'],
    ['Ответ: ', 'Answer: '],
    ['Почти! Правильный ответ: ', 'Not quite! The correct answer is: '],
    ['Сначала добавь активные треки на колесо.', 'Add active tracks to the wheel first.'],
    ['В этом колесе не нашлось доступных аудиофрагментов.', 'No playable audio previews were found for this wheel.'],
    ['Фрагмент играет...', 'Playing clip...'],
    ['ОЧКИ', 'SCORE'],
    ['Раунд', 'Round'],
    ['Итог:', 'Final:'],
    ['Исполнитель:', 'Artist:'],
    ['Релиз:', 'Release:'],
    ['Начало названия:', 'Title starts with:'],
    ['Остановить', 'Stop'],
    ['В игре: {} уникальных треков из текущего колеса.', 'In this game: {} unique tracks from the current wheel.'],
    ['Треков в колесе: {}', 'Tracks in wheel: {}'],
    ['Раунд {}', 'Round {}'],
    ['Итог: {} очков · сыграно раундов: {}', 'Final: {} points · rounds played: {}'],
    ['DiscoWheel — наверх', 'DiscoWheel — back to top'],
    ['Скопировать ссылку на это колесо', 'Copy link to this wheel'],
    ['Конфетти при победе', 'Confetti on win'],
    ['Звуковые эффекты', 'Sound effects'],
    ['Language / Язык', 'Language / Язык'],

    // search
    ['Артист', 'Artist'],
    ['Альбом', 'Album'],
    ['Трек', 'Track'],
    ['Найти', 'Search'],
    ['Поиск артиста на Genius...', 'Search artist on Genius...'],
    ['Поиск альбома на Genius...', 'Search album on Genius...'],
    ['Поиск трека на Genius...', 'Search track on Genius...'],
    ['Включать совместные треки / фиты', 'Include collaborations / features'],
    ['Фильтры импорта', 'Import filters'],
    ['Без ремиксов', 'No remixes'],
    ['Без live', 'No live'],
    ['Без инструменталов', 'No instrumentals'],
    ['Без скитов и интерлюдий', 'No skits or interludes'],
    ['Год от', 'Year from'],
    ['Год до', 'Year to'],
    ['Например, 2018', 'e.g. 2018'],
    ['Например, 2026', 'e.g. 2026'],
    ['Действуют только на новые импорты. Треки без известного года не попадут в заданный диапазон.', 'Apply to new imports only. Tracks with no known year won’t fall within the selected range.'],
    ['Одиночные треки или список:', 'Single tracks or a list:'],
    ['Вписать трек', 'Type a track'],
    ['Вставить списком', 'Paste a list'],
    ['+ Добавить на колесо', '+ Add to wheel'],
    ['Вставьте треки построчно в формате', 'Paste tracks line by line in the format'],
    ['Исполнитель - Название', 'Artist - Title'],
    ['Исполнитель', 'Artist'],
    ['Название трека', 'Track title'],
    ['Список треков', 'Track list'],
    ['Oxxxymiron - Горгород Хаски - Панелька Travis Scott - SICKO MODE', 'Drake - God’s Plan\nThe Weeknd - Blinding Lights\nTravis Scott - SICKO MODE'],
    ['+ Добавить список', '+ Add list'],
    ['Подключаем проверку музыкальных каталогов...', 'Connecting music catalog verification...'],
    ['Удалять неподтверждённые треки (Apple Music/iTunes, Spotify и TIDAL); сниппеты и демо исключать', 'Remove unverified tracks (Apple Music/iTunes, Spotify and TIDAL); exclude snippets and demos'],
    ['Ищем...', 'Searching...'],
    ['Хватит, крутим', 'Enough, let’s spin'],
    ['Ошибка сети. Нажмите «Повторить».', 'Network error. Press “Retry”.'],
    ['↻ Повторить', '↻ Retry'],
    ['Результаты поиска:', 'Search results:'],
    ['Скрыть', 'Hide'],
    ['+ Дискография', '+ Discography'],
    ['+ Альбом', '+ Album'],
    ['+ Трек', '+ Track'],
    ['Введите запрос для поиска', 'Enter a search query'],
    ['Ничего не найдено. Попробуйте другой запрос.', 'Nothing found. Try a different query.'],
    ['✓ Подтверждённый артист Genius', '✓ Verified Genius artist'],
    ['Артист Genius', 'Genius artist'],
    ['Артист из каталога Apple Music', 'Artist from the Apple Music catalog'],
    ['Введите название трека!', 'Enter a track title!'],
    ['Вставьте хотя бы одну строку с треком!', 'Paste at least one line with a track!'],

    // saved wheels / import-export
    ['Мои колёса', 'My wheels'],
    ['сохраняются на этом устройстве', 'saved on this device'],
    ['Название нового колеса', 'New wheel name'],
    ['Сохранить', 'Save'],
    ['Нет сохранённых колёс', 'No saved wheels'],
    ['Выбери сохранённое колесо', 'Choose a saved wheel'],
    ['Открыть', 'Open'],
    ['Удалить сохранение', 'Delete saved wheel'],
    ['Экспорт JSON', 'Export JSON'],
    ['Импорт JSON', 'Import JSON'],
    ['Сначала добавь треки на колесо.', 'Add tracks to the wheel first.'],
    ['Введи название сохранённого колеса.', 'Enter a name for the saved wheel.'],
    ['Колесо слишком большое для локального сохранения.', 'The wheel is too large to save locally.'],
    ['Не удалось сохранить: в памяти браузера закончилось место.', 'Couldn’t save: browser storage is full.'],
    ['Выбери колесо из списка.', 'Pick a wheel from the list.'],
    ['Не удалось открыть сохранение.', 'Couldn’t open the saved wheel.'],
    ['Выбери колесо, которое нужно удалить.', 'Pick the wheel you want to delete.'],
    ['JSON-файл колеса подготовлен.', 'Wheel JSON file is ready.'],
    ['Файл слишком большой. Максимальный размер — 5 МБ.', 'File is too large. Maximum size is 5 MB.'],
    ['Это не файл экспорта DiscoWheel версии 1.', 'This isn’t a DiscoWheel version 1 export file.'],
    ['Колесо импортировано из JSON.', 'Wheel imported from JSON.'],
    ['Не удалось прочитать JSON-файл.', 'Couldn’t read the JSON file.'],
    ['В файле нет корректного списка блоков колеса.', 'The file has no valid list of wheel blocks.'],
    ['В колесе слишком много блоков (максимум 50).', 'The wheel has too many blocks (maximum 50).'],

    // wheel panel
    ['На колесе', 'On the wheel'],
    ['Можно смешивать артистов и менять их вес', 'You can mix artists and change their weight'],
    ['Очистить всё', 'Clear all'],
    ['⚖️ Равные шансы между блоками', '⚖️ Equal chances between blocks'],
    ['клик по 1x меняет вес', 'click 1x to change weight'],
    ['Множитель веса блока (кликните, чтобы изменить)', 'Block weight multiplier (click to change)'],
    ['Редактировать треклист', 'Edit tracklist'],
    ['Удалить блок', 'Delete block'],
    ['Нет активных треков для расчёта шансов.', 'No active tracks to calculate chances.'],
    ['Неизвестный артист', 'Unknown artist'],
    ['Блок', 'Block'],
    ['Одиночные треки', 'Single tracks'],
    ['Сингл', 'Single'],
    ['🎵 Одиночные треки', '🎵 Single tracks'],
    ['Режим игры', 'Game mode'],
    ['Классический рандом', 'Classic random'],
    ['Обычный', 'Normal'],
    ['Выбывание', 'Elimination'],
    ['Выбывание до чемпиона', 'Elimination until a champion'],
    ['Дуэли 1v1', '1v1 Duels'],
    ['Турнирные дуэли 1 на 1', '1v1 tournament duels'],
    ['Скорость вращения', 'Spin speed'],
    ['Турбо', 'Turbo'],
    ['Интрига', 'Suspense'],
    ['1.5 сек (быстро)', '1.5 s (fast)'],
    ['7.6 сек (интрига)', '7.6 s (suspense)'],
    ['Количество мест на колесе', 'Number of slots on the wheel'],
    ['мест', 'slots'],
    ['треков', 'tracks'],
    ['Исключено / выбыло:', 'Excluded / eliminated:'],
    ['Вернуть все треки', 'Restore all tracks'],
    ['Battle Royale: на выбывание', 'Battle Royale: elimination'],
    ['Старт', 'Start'],
    ['Сетка', 'Bracket'],
    ['🔄 Сброс', '🔄 Reset'],
    ['Треков в битве:', 'Tracks in battle:'],
    ['Треков в дуэлях:', 'Tracks in duels:'],
    ['Задать', 'Set'],
    ['Открыть сетку →', 'Open bracket →'],
    ['Последние выбывшие:', 'Recently eliminated:'],
    ['Вернуть всех участников битвы', 'Restore all battle participants'],
    ['Перезапустить турнир с теми же участниками', 'Restart the tournament with the same participants'],
    ['Колесо дискографии. Нажмите или нажмите пробел, чтобы крутить', 'Discography wheel. Click or press Space to spin'],
    ['КРУТИТЬ', 'SPIN'],
    ['КРУТИТЬ КОЛЕСО', 'SPIN THE WHEEL'],
    ['КРУТИТЬ НА ВЫБЫВАНИЕ', 'SPIN FOR ELIMINATION'],
    ['ЗАПУСТИТЬ ДУЭЛЬ 1v1', 'START 1v1 DUEL'],
    ['Сейчас под стрелкой:', 'Now under the pointer:'],
    ['Обновить', 'Refresh'],
    ['Перемешать и обновить сектора на колесе', 'Shuffle and refresh the wheel sectors'],
    ['Добавьте артиста, альбом или трек', 'Add an artist, album or track'],
    ['Колесо очищено', 'Wheel cleared'],
    ['🔄 Сектора обновлены', '🔄 Sectors refreshed'],
    ['🔄 Сектора перемешаны!', '🔄 Sectors shuffled!'],

    // history
    ['История выпадений', 'Spin history'],
    ['Очистить историю', 'Clear history'],
    ['История пока пуста. Покрутите колесо!', 'History is empty. Spin the wheel!'],
    ['🎲 Выпал', '🎲 Landed'],
    ['🏆 Чемпион', '🏆 Champion'],

    // winner modal
    ['Выпавший трек', 'Winning track'],
    ['ВЫПАВШИЙ ТРЕК', 'WINNING TRACK'],
    ['Закрыть', 'Close'],
    ['Закрыть (Esc)', 'Close (Esc)'],
    ['Обложка', 'Cover'],
    ['Аудиопревью (30 сек)', 'Audio preview (30 s)'],
    ['⏳ Загружаем аудиопревью...', '⏳ Loading audio preview...'],
    ['Аудиопревью недоступно для этого трека', 'Audio preview isn’t available for this track'],
    ['▶ Найти этот трек на YouTube', '▶ Find this track on YouTube'],
    ['Открыть поиск этого трека на YouTube', 'Search for this track on YouTube'],
    ['ПОКАЗАТЬ ЧЕМПИОНА БИТВЫ!', 'SHOW THE BATTLE CHAMPION!'],
    ['Слушать в Spotify', 'Listen on Spotify'],
    ['Текст на Genius', 'Lyrics on Genius'],
    ['Убрать с колеса', 'Remove from wheel'],
    ['Крутить ещё', 'Spin again'],
    ['Крутить снова', 'Spin again'],
    ['Готово', 'Done'],
    ['⚔️ ТРЕК ВЫБЫЛ', '⚔️ TRACK ELIMINATED'],
    ['🔥 В битве остался всего 1 трек — Чемпион!', '🔥 Only 1 track left in the battle — the Champion!'],
    ['Вернуть в битву', 'Return to battle'],
    ['Следующий раунд', 'Next round'],
    ['🏆 ЧЕМПИОН БИТВЫ!', '🏆 BATTLE CHAMPION!'],
    ['Сбросить битву', 'Reset battle'],
    ['Трек возвращён в битву!', 'Track returned to the battle!'],
    ['Трек убран с колеса', 'Track removed from the wheel'],
    ['⏳ Загрузка...', '⏳ Loading...'],
    ['Нет превью', 'No preview'],
    ['Превью нет — можно найти трек на YouTube', 'No preview — you can find the track on YouTube'],
    ['⏸ Пауза', '⏸ Pause'],
    ['Пауза', 'Pause'],
    ['Слушать превью', 'Play preview'],
    ['Слушать до 30 секунд', 'Listen for up to 30 seconds'],
    ['Ищем точное превью в Apple Music…', 'Looking for an exact preview in Apple Music…'],
    ['Точное превью Apple Music не найдено', 'No exact Apple Music preview found'],
    ['Не удалось запустить аудиопревью.', 'Couldn’t start the audio preview.'],
    ['Точное превью для этого трека в Apple Music не найдено.', 'No exact Apple Music preview was found for this track.'],
    ['Apple Music временно не ответил. Нажмите ▶, чтобы повторить поиск.', 'Apple Music temporarily didn’t respond. Press ▶ to retry the search.'],
    ['Превью найдено, но браузер не смог его воспроизвести.', 'Preview found, but the browser couldn’t play it.'],

    // duel
    ['Дуэль треков', 'Track duel'],
    ['⚔️ ДУЭЛЬ 1 НА 1', '⚔️ 1v1 DUEL'],
    ['Послушайте оба отрывка и выберите трек, который проходит дальше!', 'Listen to both clips and pick the track that moves on!'],
    ['Трек A', 'Track A'],
    ['Трек B', 'Track B'],
    ['▶ Найти на YouTube', '▶ Find on YouTube'],
    ['👑 Проходит дальше', '👑 Advances'],
    ['Не удалось выполнить действие дуэли.', 'Couldn’t perform the duel action.'],
    ['Для дуэли нужно минимум 2 активных трека!', 'A duel needs at least 2 active tracks!'],

    // bracket
    ['Турнирная сетка', 'Tournament bracket'],
    ['Турнирная сетка Battle Royale', 'Battle Royale bracket'],
    ['Этап', 'Stage'],
    ['🌿 Сетка этапов', '🌿 Stage bracket'],
    ['🏅 Места и выбывшие', '🏅 Rankings and eliminated'],
    ['Скачать PNG', 'Download PNG'],
    ['Финал (1/1)', 'Final (1/1)'],
    ['Полуфинал (1/2)', 'Semifinal (1/2)'],
    ['1/4 финала', 'Quarterfinal'],
    ['1/8 финала', 'Round of 16'],
    ['1/16 финала', 'Round of 32'],
    ['1/32 финала', 'Round of 64'],
    ['🔥 Финал (2)', '🔥 Final (2)'],
    ['⚡ 1/2 финала (4)', '⚡ Semifinal (4)'],
    ['🎯 1/4 финала (8)', '🎯 Quarterfinal (8)'],
    ['⚔️ 1/8 финала (16)', '⚔️ Round of 16 (16)'],
    ['👑 ПОБЕДИТЕЛЬ БИТВЫ', '👑 BATTLE WINNER'],
    ['Ожидает чемпиона', 'Awaiting champion'],
    ['В игре', 'In play'],
    ['В ИГРЕ', 'IN PLAY'],
    ['ЧЕМПИОН', 'CHAMPION'],
    ['Прошёл ✓', 'Advanced ✓'],
    ['Выбыл', 'Eliminated'],
    ['Пока нет участников турнира.', 'No tournament participants yet.'],
    ['Добавьте треки на колесо и задайте размер битвы, чтобы увидеть турнирную сетку.', 'Add tracks to the wheel and set the battle size to see the bracket.'],
    ['ИТОГИ ТУРНИРА', 'TOURNAMENT RESULTS'],
    ['участников', 'participants'],
    ['Не удалось создать изображение на этом устройстве.', 'Couldn’t create the image on this device.'],
    ['Браузер не смог подготовить PNG.', 'The browser couldn’t prepare the PNG.'],
    ['Итоги турнира сохранены в PNG.', 'Tournament results saved as PNG.'],
    ['Добавьте минимум 2 трека для битвы!', 'Add at least 2 tracks for the battle!'],
    ['🔄 Битва перезапущена с теми же участниками!', '🔄 Battle restarted with the same participants!'],
    ['Все выбывшие треки возвращены на колесо!', 'All eliminated tracks were returned to the wheel!'],
    ['Добавьте хотя бы 1 трек на колесо!', 'Add at least 1 track to the wheel!'],
    ['Сначала добавьте треки на колесо!', 'Add tracks to the wheel first!'],

    // track editor
    ['Редактор треков', 'Track editor'],
    ['Треклист блока', 'Block tracklist'],
    ['Все', 'All'],
    ['Только сольные', 'Solo only'],
    ['Только фиты', 'Features only'],
    ['Все годы', 'All years'],
    ['Поиск по названию или исполнителю...', 'Search by title or artist...'],
    ['Оставить только эти', 'Keep only these'],
    ['Оставить включёнными только отфильтрованные треки', 'Keep only the filtered tracks enabled'],
    ['Вкл. все', 'Enable all'],
    ['Снять', 'Deselect'],
    ['Вернуть выбывшие', 'Restore eliminated'],
    ['Активно:', 'Active:'],
    ['По этому фильтру треков не найдено', 'No tracks match this filter'],

    // share / link
    ['🔗 Ссылка на колесо скопирована!', '🔗 Wheel link copied!'],
    ['🔗 Ссылка обновлена в адресной строке!', '🔗 Link updated in the address bar!'],
    ['Не удалось сформировать ссылку', 'Couldn’t build the link'],
    ['Загружаем общее колесо по ссылке...', 'Loading the shared wheel from the link...'],
    ['🎡 Общее колесо успешно загружено!', '🎡 Shared wheel loaded!'],

    // catalog / import messages
    ['Годы поменяны местами: начало диапазона не может быть позже конца.', 'Years swapped: the start of the range can’t be later than the end.'],
    ['Apple Music/iTunes вернул некорректный ответ.', 'Apple Music/iTunes returned an invalid response.'],
    ['Apple Music/iTunes не ответил. Возможно, превышен лимит запросов.', 'Apple Music/iTunes didn’t respond. The request limit may have been exceeded.'],
    ['Apple Music/iTunes не ответил вовремя. Возможно, превышен лимит запросов.', 'Apple Music/iTunes didn’t respond in time. The request limit may have been exceeded.'],
    ['Apple Music/iTunes не вернул список артистов.', 'Apple Music/iTunes returned no list of artists.'],
    ['Apple Music/iTunes не вернул список релизов артиста.', 'Apple Music/iTunes returned no list of the artist’s releases.'],
    ['Apple Music/iTunes вернул неполный список релизов (более 200). Импорт остановлен, чтобы не потерять песни.', 'Apple Music/iTunes returned an incomplete list of releases (over 200). Import stopped so no songs are lost.'],
    ['В Apple Music/iTunes не найдены альбомы или синглы этого артиста.', 'No albums or singles by this artist were found in Apple Music/iTunes.'],
    ['Apple Music/iTunes не вернул песни релизов артиста.', 'Apple Music/iTunes returned no songs for the artist’s releases.'],
    ['Один из релизов превысил лимит ответа Apple Music/iTunes. Импорт остановлен, чтобы не потерять часть треков.', 'One of the releases exceeded the Apple Music/iTunes response limit. Import stopped so no tracks are lost.'],
    ['Apple Music/iTunes не вернул список альбомов.', 'Apple Music/iTunes returned no list of albums.'],
    ['Apple Music/iTunes не вернул треклист альбома.', 'Apple Music/iTunes returned no album tracklist.'],
    ['Недостаточно данных для поиска в Apple Music/iTunes.', 'Not enough data to search Apple Music/iTunes.'],
    ['ошибка поиска треклиста альбома', 'album tracklist search error'],
    ['ошибка Apple Music/iTunes lookup', 'Apple Music/iTunes lookup error'],
    ['Apple Music/iTunes вернул некорректный список треков.', 'Apple Music/iTunes returned an invalid track list.'],
    ['Apple Music/iTunes ограничил поиск первыми 200 результатами. Невозможно гарантировать полную проверку каталога; импорт остановлен.', 'Apple Music/iTunes limited the search to the first 200 results. A complete catalog check can’t be guaranteed; import stopped.'],
    ['ошибка Apple Music/iTunes', 'Apple Music/iTunes error'],
    ['Apple Music/iTunes недоступен.', 'Apple Music/iTunes is unavailable.'],
    ['Проверка остановлена пользователем. Импорт отменён, чтобы не добавлять непроверенные треки.', 'Verification stopped by the user. Import cancelled so unchecked tracks aren’t added.'],
    ['не подключён', 'not connected'],
    ['некорректный ответ Genius', 'invalid Genius response'],
    ['ошибка сети', 'network error'],
    ['все прокси недоступны', 'all proxies unavailable'],
    ['Genius не ответил — показываю исполнителей из Apple Music.', 'Genius didn’t respond — showing artists from Apple Music.'],
    ['Genius не ответил, а Apple Music не нашёл совпадений.', 'Genius didn’t respond, and Apple Music found no matches.'],
    ['ошибка поиска', 'search error'],
    ['неизвестная ошибка', 'unknown error'],
    ['ошибка проверки', 'verification error'],
    ['Трек не подтверждён в Apple Music/iTunes, Spotify или TIDAL — удалён из импорта.', 'Track isn’t confirmed in Apple Music/iTunes, Spotify or TIDAL — removed from the import.'],
    ['Трек исключён фильтрами импорта.', 'Track excluded by import filters.'],
    ['После применения фильтров в каталоге не осталось подходящих треков.', 'No matching tracks left in the catalog after applying filters.'],
    ['Apple Music не смог полностью проверить песни артиста.', 'Apple Music couldn’t fully verify the artist’s songs.'],
    ['Apple Music не вернул полноформатные песни этого исполнителя.', 'Apple Music returned no full-length songs by this artist.'],
    ['После проверки музыкальных каталогов в альбоме не осталось подтверждённых треков', 'After checking music catalogs, the album has no verified tracks left'],

    // dynamic fragments
    ['Ошибка запуска интерфейса. Подробности есть в консоли браузера.', 'Interface failed to start. See the browser console for details.'],
    ['4.5 сек', '4.5 s']
  ];

  // {} = dynamic part (translated recursively when it is itself a known phrase)
  var PATTERN_LIST = [
    ['Осталось в битве: {} из {} (всего в пуле: {})', 'Left in battle: {} of {} (total in pool: {})'],
    ['В сетке осталось: {} из {} (всего в пуле: {})', 'Left in bracket: {} of {} (total in pool: {})'],
    ['Осталось в битве: {} из {}', 'Left in battle: {} of {}'],
    ['Осталось в битве: {}', 'Left in battle: {}'],
    ['Осталось в игре: {} из {}', 'Remaining: {} of {}'],
    ['Осталось в игре: {}', 'Remaining: {}'],
    ['В сетке осталось: {} треков', 'Left in bracket: {} tracks'],
    ['В сетке осталось: {}', 'Left in bracket: {}'],
    ['Осталось: {}', 'Left: {}'],
    ['Последние выбывшие: {}', 'Recently eliminated: {}'],
    ['Genius: {}. Apple Music: {}', 'Genius: {}. Apple Music: {}'],
    ['Активно: {} из {}', 'Active: {} of {}'],
    ['Активно: {}', 'Active: {}'],
    ['из {}', 'of {}'],
    ['На колесе: {} из {} треков', 'On the wheel: {} of {} tracks'],
    ['Все годы ({})', 'All years ({})'],
    ['Участников сетки: {} • В игре: {} • Выбыло: {}', 'Bracket participants: {} • In play: {} • Eliminated: {}'],
    ['{} • (выбыл)', '{} • (eliminated)'],
    ['{} сек', '{} s'],
    ['Раунд ({})', 'Round ({})'],
    ['Слот #{} (ожидание)', 'Slot #{} (waiting)'],
    ['⚔️ #{} место ({})', '⚔️ #{} place ({})'],
    ['🏆 Победил vs {}', '🏆 Won vs {}'],
    ['🏆 Дальше проходит: {}', '🏆 Advances: {}'],
    ['Добавить {} на колесо', 'Add {} to the wheel'],
    ['Можно хранить не больше {} колёс. Удали одно старое.', 'You can store at most {} wheels. Delete an old one.'],
    ['Колесо «{}» сохранено.', 'Wheel “{}” saved.'],
    ['Открыто колесо «{}».', 'Opened wheel “{}”.'],
    ['Сохранение «{}» удалено.', 'Saved wheel “{}” deleted.'],
    ['✓ Доступные каталоги для проверки: {}.', '✓ Catalogs available for verification: {}.'],
    ['Проверка каталогов не завершилась полностью: {}. Импорт будет отменён, чтобы не добавлять неподтверждённые треки.', 'Catalog verification didn’t complete fully: {}. Import will be cancelled so unverified tracks aren’t added.'],
    ['Каталоги: проверено {}/{} {}...', 'Catalogs: checked {}/{} {}...'],
    ['Проверка каталогов: подтверждено {}, удалено {} неподтверждённых.', 'Catalog check: {} confirmed, {} unconfirmed removed.'],
    ['Проверка завершена: Apple Music/iTunes — {}, Spotify — {}, TIDAL — {}.', 'Check complete: Apple Music/iTunes — {}, Spotify — {}, TIDAL — {}.'],
    ['{}: тайм-аут', '{}: timeout'],
    ['Не удалось получить ответ Genius. Worker: {}. Прокси: {}', 'Couldn’t get a response from Genius. Worker: {}. Proxies: {}'],
    ['Ищем на Genius: «{}»...', 'Searching Genius: “{}”...'],
    ['Ошибка поиска Genius: {}', 'Genius search error: {}'],
    ['Найдено результатов: {}', 'Results found: {}'],
    ['Genius вернул некорректный список песен на странице {}.', 'Genius returned an invalid song list on page {}.'],
    ['Загружаем дискографию с Genius: страница {}...', 'Loading discography from Genius: page {}...'],
    ['Genius вернул не менее {} записей. Импорт остановлен, чтобы не создавать неполную дискографию.', 'Genius returned at least {} entries. Import stopped to avoid creating an incomplete discography.'],
    ['Загружаем треки с Genius: {}...', 'Loading tracks from Genius: {}...'],
    ['Обрабатываем дискографию {}...', 'Processing discography {}...'],
    ['Проверяем дискографию {} в музыкальных каталогах...', 'Checking discography {} in music catalogs...'],
    ['Импорт отменён: проверка музыкальных каталогов не завершилась. {}', 'Import cancelled: music catalog verification didn’t complete. {}'],
    ['Фильтры импорта убрали {} трек(ов).', 'Import filters removed {} track(s).'],
    ['После проверки музыкальных каталогов у «{}» не осталось подтверждённых треков', 'After checking music catalogs, “{}” has no verified tracks left'],
    ['🎤 Добавлено с Genius: {} ({} подтверждено из {} записей)', '🎤 Added from Genius: {} ({} verified out of {} entries)'],
    ['Genius сейчас недоступен — дискография «{}» загружена из Apple Music.', 'Genius is unavailable right now — the “{}” discography was loaded from Apple Music.'],
    ['Не удалось загрузить «{}». Genius: {}. Apple Music тоже не смог подтвердить каталог.', 'Couldn’t load “{}”. Genius: {}. Apple Music couldn’t confirm the catalog either.'],
    ['Загружаем релизы из Apple Music: {}...', 'Loading releases from Apple Music: {}...'],
    ['🎤 Добавлено из Apple Music: {} ({} подтверждённых треков)', '🎤 Added from Apple Music: {} ({} verified tracks)'],
    ['Не удалось загрузить каталог Apple Music для «{}»: {}', 'Couldn’t load the Apple Music catalog for “{}”: {}'],
    ['Загружаем альбом с Genius: «{}»...', 'Loading album from Genius: “{}”...'],
    ['Проверяем альбом «{}» в музыкальных каталогах...', 'Checking album “{}” in music catalogs...'],
    ['💿 Альбом добавлен с Genius ({} треков)', '💿 Album added from Genius ({} tracks)'],
    ['Не удалось загрузить альбом «{}» с Genius: {}', 'Couldn’t load album “{}” from Genius: {}'],
    ['Проверяем «{}» в музыкальных каталогах...', 'Checking “{}” in music catalogs...'],
    ['Проверка каталогов не завершилась: {}', 'Catalog verification didn’t complete: {}'],
    ['Трек не добавлен: проверка каталогов не завершилась. {}', 'Track not added: catalog verification didn’t complete. {}'],
    ['🎵 Трек добавлен: {}', '🎵 Track added: {}'],
    ['⚔️ Сформирована битва ровно на {} треков!', '⚔️ Battle created with exactly {} tracks!'],
    ['📋 Добавлено треков из списка: {}', '📋 Tracks added from the list: {}']
  ];

  function plural(n, one, many) { return n + ' ' + (Number(n) === 1 ? one : many); }
  var FUNCS = [
    [/^(\d+) (?:трек|трека|треков)$/, function (m) { return plural(m[1], 'track', 'tracks'); }],
    [/^(\d+) (?:строка|строки|строк)$/, function (m) { return plural(m[1], 'line', 'lines'); }]
  ];

  // ----------------------------------------------------------------- engine
  var EXACT = Object.create(null);
  EXACT_LIST.forEach(function (p) { EXACT[norm(p[0])] = p[1]; });

  function norm(s) { return String(s).replace(/\s+/g, ' ').trim(); }
  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  var PATTERNS = PATTERN_LIST.map(function (p) {
    var key = norm(p[0]);
    var literal = key.replace(/\{\}/g, '').length;
    var src = '^' + escapeRe(key).replace(/\\\{\\\}/g, '([\\s\\S]+?)') + '$';
    return { re: new RegExp(src), en: p[1], weight: literal };
  }).sort(function (a, b) { return b.weight - a.weight; });

  function fill(template, groups) {
    var i = 0;
    return template.replace(/\{\}/g, function () {
      var g = groups[i++];
      return g === undefined ? '' : translateInner(g);
    });
  }

  function translateInner(s) {
    var hit = lookup(norm(s));
    return hit === null ? s : hit;
  }

  function lookup(n) {
    if (!n) return null;
    if (n in EXACT) return EXACT[n];
    var i, m;
    for (i = 0; i < FUNCS.length; i++) {
      m = FUNCS[i][0].exec(n);
      if (m) return FUNCS[i][1](m);
    }
    for (i = 0; i < PATTERNS.length; i++) {
      m = PATTERNS[i].re.exec(n);
      if (m) return fill(PATTERNS[i].en, m.slice(1));
    }
    return null;
  }

  var CYR = /[А-Яа-яЁё]/;

  function translateString(s) {
    if (typeof s !== 'string' || !CYR.test(s)) return s;
    var hit = lookup(norm(s));
    if (hit === null) return s;
    var lead = s.match(/^\s*/)[0];
    var trail = s.match(/\s*$/)[0];
    return lead + hit + trail;
  }

  // ----------------------------------------------------------- DOM handling
  var lang = 'ru';
  var ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1 };       // not translated at all
  var SKIP_TEXT_PARENTS = { TEXTAREA: 1, CANVAS: 1 };          // user input / fallback text: attributes only
  var textState = new WeakMap(); // text node -> { ru, en }

  function translateTextNode(node) {
    if (node.parentNode && SKIP_TEXT_PARENTS[node.parentNode.nodeName]) return;
    var state = textState.get(node);
    var value = node.nodeValue;
    if (state && value === state.en) return;       // already translated by us
    if (!CYR.test(value)) { if (state) textState.delete(node); return; }
    var en = translateString(value);
    if (en === value) { if (state) textState.delete(node); return; }
    textState.set(node, { ru: value, en: en });
    node.nodeValue = en;
  }

  function translateAttrs(el) {
    var store = el.__dwAttrs || (el.__dwAttrs = {});
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i];
      if (!el.hasAttribute(a)) continue;
      var value = el.getAttribute(a);
      var st = store[a];
      if (st && value === st.en) continue;
      if (!CYR.test(value)) { delete store[a]; continue; }
      var en = translateString(value);
      if (en === value) { delete store[a]; continue; }
      store[a] = { ru: value, en: en };
      el.setAttribute(a, en);
    }
  }

  function translateTree(root) {
    if (!root) return;
    if (root.nodeType === 3) { translateTextNode(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 11) return;
    if (root.nodeType === 1) {
      if (SKIP_TAGS[root.tagName]) return;
      translateAttrs(root);
    }
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (n.nodeType === 1 && SKIP_TAGS[n.tagName]) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var n = walker.nextNode();
    while (n) {
      if (n.nodeType === 3) translateTextNode(n); else translateAttrs(n);
      n = walker.nextNode();
    }
  }

  function restoreTree(root) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (n.nodeType === 1 && SKIP_TAGS[n.tagName]) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var n = walker.currentNode === root ? walker.nextNode() : walker.currentNode;
    // include the root element itself for attributes
    if (root.nodeType === 1) restoreAttrs(root);
    while (n) {
      if (n.nodeType === 3) {
        var st = textState.get(n);
        if (st && n.nodeValue === st.en) n.nodeValue = st.ru;
        textState.delete(n);
      } else restoreAttrs(n);
      n = walker.nextNode();
    }
  }

  function restoreAttrs(el) {
    var store = el.__dwAttrs;
    if (!store) return;
    Object.keys(store).forEach(function (a) {
      if (el.getAttribute(a) === store[a].en) el.setAttribute(a, store[a].ru);
    });
    el.__dwAttrs = {};
  }

  var observer = null;
  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver(function (records) {
      if (lang !== 'en') return;
      for (var i = 0; i < records.length; i++) {
        var r = records[i];
        if (r.type === 'characterData') translateTextNode(r.target);
        else if (r.type === 'attributes') translateAttrs(r.target);
        else if (r.type === 'childList') {
          for (var j = 0; j < r.addedNodes.length; j++) translateTree(r.addedNodes[j]);
        }
      }
    });
    observer.observe(document.body, {
      subtree: true, childList: true, characterData: true,
      attributes: true, attributeFilter: ATTRS
    });
  }

  var TITLE = { ru: null, en: 'DiscoWheel — Discography Wheel' };

  function applyLanguage(next, opts) {
    opts = opts || {};
    var prev = lang;
    lang = next === 'en' ? 'en' : 'ru';
    document.documentElement.lang = lang;
    if (TITLE.ru === null) TITLE.ru = document.title;
    document.title = lang === 'en' ? TITLE.en : TITLE.ru;

    var btn = document.getElementById('lang-toggle-btn');
    if (btn) {
      var label = btn.querySelector('span');
      if (label) label.textContent = lang === 'en' ? 'EN' : 'RU';
      btn.setAttribute('aria-pressed', lang === 'en' ? 'true' : 'false');
    }

    if (lang === 'en') {
      startObserver();
      translateTree(document.body);
    } else if (prev === 'en') {
      restoreTree(document.body);
    }

    // Canvas text is not part of the DOM, so ask the app to repaint it. This is
    // also needed on first load in English because the wheel is drawn before
    // this script runs.
    if ((opts.initial && lang === 'en') || (!opts.initial && prev !== lang)) {
      try { if (typeof window.drawWheel === 'function') window.drawWheel(); } catch (e) {}
    }

    if (!opts.initial && prev !== lang) {
      try { localStorage.setItem(STORAGE_LANG_KEY, lang); } catch (e) {}
      document.dispatchEvent(new CustomEvent('dw:langchange', { detail: { lang: lang } }));
    }
  }

  function initialLanguage() {
    try {
      var q = new URLSearchParams(location.search).get('lang');
      if (q === 'en' || q === 'ru') {
        try { localStorage.setItem(STORAGE_LANG_KEY, q); } catch (e) {}
        return q;
      }
    } catch (e) {}
    try {
      var saved = localStorage.getItem(STORAGE_LANG_KEY);
      if (saved === 'en' || saved === 'ru') return saved;
    } catch (e) {}
    return 'ru';
  }

  // Public helpers used by canvas drawing code in index.html.
  window.dwLang = function () { return lang; };
  window.dwT = function (s) { return lang === 'en' ? translateString(s) : s; };
  window.dwSetLanguage = function (l) { applyLanguage(l); };

  function boot() {
    var btn = document.getElementById('lang-toggle-btn');
    if (btn) btn.addEventListener('click', function () { applyLanguage(lang === 'en' ? 'ru' : 'en'); });
    applyLanguage(initialLanguage(), { initial: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

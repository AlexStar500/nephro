/* NEPHRO HUB — i18n: русский (по умолчанию), English, Polski. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};
  const DATA = NS.I18N_DATA || { en: {}, pl: {}, patterns: [] };
  const LANGS = { ru: 'Русский', en: 'English', pl: 'Polski' };
  const STORAGE_KEY = 'nephro.lang';
  const CYR = /[А-Яа-яЁё]/;

  // Ручные правки поверх машинного словаря — короткие подписи интерфейса.
  const OVERRIDES = {
    en: {
      'Главная': 'Home', 'Нейросеть': 'AI Chat', 'Справка': 'Help', 'Команды': 'Commands',
      'Пароли': 'Passwords', 'Градиенты': 'Gradients', 'Перевод': 'Translate', 'Утилиты': 'Utilities',
      'Проверка пароля': 'Password check', 'Проверить утечки': 'Check breaches', 'Фраза-пароль': 'Passphrase',
      'Сгенерировать': 'Generate', 'Сгенерировать пароли': 'Generate passwords', 'Сгенерировать фразу': 'Generate phrase',
      'Показать пароль': 'Show password', 'Скопировать': 'Copy', 'Очистить': 'Clear', 'Перевести': 'Translate',
      'Предпросмотр': 'Preview', 'Настройки': 'Settings', 'Готовые пресеты': 'Presets',
      'Случайный градиент': 'Random gradient', 'Скачать PNG': 'Download PNG', 'Скопировать CSS': 'Copy CSS',
      'Случайное': 'Random', 'Кубики': 'Dice', 'Даты и время': 'Date & time', 'Единицы': 'Units',
      'JWT и URL': 'JWT & URL', 'JWT-декодер': 'JWT decoder', 'Разбор URL': 'URL parser', 'QR-код': 'QR code',
      'Цвет': 'Color', 'Кодировки и JSON': 'Encodings & JSON', 'Генератор': 'Generator',
      'очень слабый': 'very weak', 'слабый': 'weak', 'средний': 'medium', 'крепкий': 'strong', 'очень крепкий': 'very strong',
      'Готово': 'Done', 'нейросеть не настроена': 'AI not configured', 'Контраст': 'Contrast',
      'Поиск команды…': 'Search command…', 'Отпусти картинку здесь': 'Drop image here',
      'Статические файлы': 'Static files', 'Статические файлы для curl': 'Static files for curl',
      'без повторов': 'without repeats', '(без повторов)': ' (without repeats)',
      'Русский': 'Russian', 'Английский': 'English', 'Польский': 'Polish', 'Определить язык': 'Detect language',
      'Язык': 'Language', 'В': 'To', 'С': 'From', 'От': 'From', 'До': 'To', 'Вписать': 'Fit', 'Вы': 'You',
      'есть (не проверяется)': 'present (not verified)', 'отсутствует': 'missing', '(по умолчанию)': '(default)', 'по умолчанию': 'default',
      '— СРОК ИСТЁК': '— EXPIRED', '— ещё не действует': '— not yet valid', '— действителен': '— valid',
      'Пароль не введён': 'Password not entered',
      'Хороший пароль; для важных аккаунтов можно сделать ещё длиннее': 'Good password; for important accounts you can make it longer',
      'Пароль есть в списке самых распространённых': 'Password is in the list of the most common ones',
      'Короче 8 символов': 'Shorter than 8 characters',
      'Используется только один тип символов': 'Only one character type is used',
      'Есть три и более одинаковых символа подряд': 'Three or more identical characters in a row',
      'Есть последовательность символов (1234, abcd, qwerty…)': 'Contains a sequence of characters (1234, abcd, qwerty…)',
      'Содержит год — такие пароли легко угадать': 'Contains a year — such passwords are easy to guess',
      'Похоже на слово с цифрами на конце': 'Looks like a word with digits at the end',
      'Состоит из одного повторяющегося символа': 'Consists of one repeated character',
      'Состоит из повторов': 'Consists of repeated characters',
      'строчные': 'lowercase', 'заглавные': 'uppercase', 'цифры': 'digits', 'символы': 'symbols',
      'в': 'to', 'и': 'and',
      'Закат': 'Sunset', 'Океан': 'Ocean', 'Неон': 'Neon', 'Лес': 'Forest', 'Лаванда': 'Lavender', 'Огонь': 'Fire', 'Радуга': 'Rainbow', 'Сияние': 'Glow',
      'Найдено': 'Found', 'Раздел': 'Section', 'Инструмент': 'Tool', 'Пример ASCL': 'ASCL example', 'Шаблон': 'Template',
      'Команда': 'Command', 'Версия': 'Version', 'Команда палитры': 'Palette command', 'текущая версия': 'current version',
      'Очистить блокнот?': 'Clear the notepad?', 'Загружено из браузера': 'Loaded from browser',
      'Блокнот': 'Notepad', 'блокнот': 'notepad', 'таймер': 'timer', 'Таймер обратного отсчёта': 'Countdown timer', 'Экранировать': 'Escape HTML', 'Раскодировать': 'Unescape HTML',
      'Зашифровать': 'Encrypt', 'Расшифровать': 'Decrypt', 'В Морзе': 'To Morse', 'Из Морзе': 'From Morse',
      'Число → римское': 'Number → Roman', 'Римское → число': 'Roman → number',
      'Введите запрос — поиск идёт по разделам, инструментам, примерам ASCL, шаблонам промптов, командам и API.': 'Enter a query — search covers sections, tools, ASCL examples, prompt templates, commands and API.',
      'Ничего не найдено. Попробуйте другой запрос.': 'Nothing found. Try another query.',
      'Везде': 'All', 'По сайту': 'This site', 'В интернете (DuckDuckGo)': 'Web (DuckDuckGo)', 'Поиск по сайту и в интернете': 'Search site and web',
      'В интернете · DuckDuckGo': 'On the web · DuckDuckGo', 'Открыть в DuckDuckGo': 'Open in DuckDuckGo', 'Ищу в DuckDuckGo…': 'Searching DuckDuckGo…',
      'Мгновенный ответ': 'Instant answer', 'Открыть источник': 'Open source',
      'Можно открыть полный поиск DuckDuckGo по кнопке выше.': 'You can open full DuckDuckGo search with the button above.',
      'DuckDuckGo не вернул мгновенных ответов. Откройте полный поиск по кнопке выше.': 'DuckDuckGo returned no instant answers. Open full search with the button above.',
      'Глобальный поиск недоступен': 'Global search is unavailable', 'DuckDuckGo не ответил вовремя': 'DuckDuckGo did not respond in time',
      'Не удалось подключиться к DuckDuckGo': 'Could not connect to DuckDuckGo', 'DuckDuckGo вернул не JSON': 'DuckDuckGo returned invalid JSON',
      'Ищет по разделам, вкладкам утилит, примерам ASCL, шаблонам промптов, командам палитры, версиям и файлам API. Глобальный поиск — через DuckDuckGo: мгновенные ответы, связанные темы и переход к полному поиску.': 'Searches sections, utility tabs, ASCL examples, prompt templates, palette commands, versions and API files. Global search uses DuckDuckGo: instant answers, related topics and a link to full search.',
      'Найти': 'Search', 'Мне повезёт': "I'm Feeling Lucky", 'Сайт': 'Site', 'Все разделы': 'All sections', 'Все статьи': 'All articles',
      'Статьи и руководства': 'Articles and guides', 'Статья не найдена': 'Article not found', 'Другие статьи': 'More articles',
      'Читать': 'Read', 'Искать по сайту': 'Search site', 'Поиск по статьям…': 'Search articles…',
      'Что найти в Википедии?': 'Search Wikipedia', 'К поиску': 'Back to search', 'Открыть в Википедии': 'Open on Wikipedia',
      'Читать полностью в Википедии': 'Read full article on Wikipedia', 'Статья из Википедии': 'Wikipedia article',
      'Загружаю статью из Википедии…': 'Loading Wikipedia article…', 'Не удалось открыть статью': 'Could not open article',
      'Открыть поиск в Википедии': 'Open Wikipedia search', 'Википедия': 'Wikipedia',
      'Генератор, шаблоны промптов, операции': 'Generator, prompt templates, operations',
      'Сглаживание, фильтры, палитра, ASCII': 'Smoothing, filters, palette, ASCII',
      '16 провайдеров, ключ в браузере, стиль текста': '16 providers, key in browser, text styling',
      'Поиск и чтение статей на разных языках': 'Search and read articles in many languages',
      'Проверка надёжности, генератор, утечки': 'Strength check, generator, breaches',
      'CSS-градиенты и экспорт в PNG': 'CSS gradients and PNG export', '90+ языков, быстрые пары': '90+ languages, quick pairs',
      'Выражения, функции, история': 'Expressions, functions, history', 'Сайт, DuckDuckGo и Википедия': 'Site, DuckDuckGo and Wikipedia',
      'Цвет, JSON, даты, единицы, QR, шифры, таймер, блокнот': 'Color, JSON, dates, units, QR, ciphers, timer, notepad',
      'Что нового в 1.2.0, 1.1.0 и 1.0.0': "What's new in 1.2.0, 1.1.0 and 1.0.0",
      'Поиск по сайту, интернету, Википедии и статьям…': 'Search the site, web, Wikipedia and articles…',
      'Поиск по сайту, интернету, Википедии и статьям — и все инструменты в одном месте': 'Search the site, web, Wikipedia and articles — all tools in one place',
      'Как пользоваться Nephro Hub': 'How to use Nephro Hub', 'Поиск: сайт, DuckDuckGo и Википедия': 'Search: site, DuckDuckGo and Wikipedia',
      'ASCL: картинки кодом': 'ASCL: pictures as code', 'Нейросеть: 16 провайдеров и стиль текста': 'AI chat: 16 providers and text styling',
      'Пароли и безопасность': 'Passwords and security', 'Стиль текста и Markdown': 'Text styling and Markdown',
      'Обзор': 'Overview', 'Безопасность': 'Security',
      'Жирный': 'Bold', 'Курсив': 'Italic', 'Жирный курсив': 'Bold italic', 'Жирный без засечек': 'Bold sans serif',
      'Курсив без засечек': 'Italic sans serif', 'Без засечек': 'Sans serif', 'Моноширинный': 'Monospace', 'Рукописный': 'Script',
      'Жирный рукописный': 'Bold script', 'Готический': 'Fraktur', 'Жирный готический': 'Bold fraktur', 'Контурный': 'Double-struck',
      'Капитель': 'Small caps', 'В кружках': 'Circled', 'Широкий': 'Fullwidth', 'ЗАГЛАВНЫЕ': 'UPPERCASE',
      'Каждое Слово': 'Title Case', 'Зачёркнутый': 'Strikethrough', 'Подчёркнутый': 'Underline', 'С пробелами': 'Spaced',
      'Вверх ногами': 'Upside down', 'Markdown: жирный': 'Markdown: bold', 'Markdown: курсив': 'Markdown: italic',
      'Markdown: заголовок': 'Markdown: heading', 'Markdown: цитата': 'Markdown: quote', 'Markdown: код': 'Markdown: code'
    },
    pl: {
      'Главная': 'Główna', 'Нейросеть': 'Czat AI', 'Справка': 'Pomoc', 'Команды': 'Polecenia',
      'Пароли': 'Hasła', 'Градиенты': 'Gradienty', 'Перевод': 'Tłumacz', 'Утилиты': 'Narzędzia',
      'Проверка пароля': 'Sprawdzanie hasła', 'Проверить утечки': 'Sprawdź wycieki', 'Фраза-пароль': 'Fraza hasłowa',
      'Сгенерировать': 'Wygeneruj', 'Сгенерировать пароли': 'Wygeneruj hasła', 'Сгенерировать фразу': 'Wygeneruj frazę',
      'Показать пароль': 'Pokaż hasło', 'Скопировать': 'Kopiuj', 'Очистить': 'Wyczyść', 'Перевести': 'Przetłumacz',
      'Предпросмотр': 'Podgląd', 'Настройки': 'Ustawienia', 'Готовые пресеты': 'Gotowe presety',
      'Случайный градиент': 'Losowy gradient', 'Скачать PNG': 'Pobierz PNG', 'Скопировать CSS': 'Kopiuj CSS',
      'Случайное': 'Losowe', 'Кубики': 'Kostki', 'Даты и время': 'Daty i czas', 'Единицы': 'Jednostki',
      'JWT и URL': 'JWT i URL', 'JWT-декодер': 'Dekoder JWT', 'Разбор URL': 'Analiza URL', 'QR-код': 'Kod QR',
      'Цвет': 'Kolor', 'Кодировки и JSON': 'Kodowania i JSON', 'Генератор': 'Generator',
      'очень слабый': 'bardzo słabe', 'слабый': 'słabe', 'средний': 'średnie', 'крепкий': 'mocne', 'очень крепкий': 'bardzo mocne',
      'Готово': 'Gotowe', 'нейросеть не настроена': 'AI nie skonfigurowano', 'Контраст': 'Kontrast',
      'Поиск команды…': 'Szukaj polecenia…', 'Отпусти картинку здесь': 'Upuść obraz tutaj',
      'Статические файлы': 'Pliki statyczne', 'Статические файлы для curl': 'Pliki statyczne dla curl',
      'без повторов': 'bez powtórzeń', '(без повторов)': ' (bez powtórzeń)',
      'Русский': 'Rosyjski', 'Английский': 'Angielski', 'Польский': 'Polski', 'Определить язык': 'Wykryj język',
      'Язык': 'Język', 'В': 'Do', 'С': 'Z', 'От': 'Od', 'До': 'Do', 'Вписать': 'Dopasuj', 'Вы': 'Ty',
      'есть (не проверяется)': 'obecny (nie weryfikowany)', 'отсутствует': 'brak', '(по умолчанию)': '(domyślnie)', 'по умолчанию': 'domyślnie',
      '— СРОК ИСТЁК': '— WYGASŁ', '— ещё не действует': '— jeszcze nie działa', '— действителен': '— ważny',
      'Пароль не введён': 'Nie wprowadzono hasła',
      'Хороший пароль; для важных аккаунтов можно сделать ещё длиннее': 'Dobre hasło; dla ważnych kont możesz zrobić je jeszcze dłuższe',
      'Пароль есть в списке самых распространённых': 'Hasło jest na liście najpopularniejszych',
      'Короче 8 символов': 'Krótsze niż 8 znaków',
      'Используется только один тип символов': 'Używany jest tylko jeden typ znaków',
      'Есть три и более одинаковых символа подряд': 'Trzy lub więcej identycznych znaków pod rząd',
      'Есть последовательность символов (1234, abcd, qwerty…)': 'Zawiera sekwencję znaków (1234, abcd, qwerty…)',
      'Содержит год — такие пароли легко угадать': 'Zawiera rok — takie hasła łatwo odgadnąć',
      'Похоже на слово с цифрами на конце': 'Wygląda jak słowo z cyframi na końcu',
      'Состоит из одного повторяющегося символа': 'Składa się z jednego powtarzanego znaku',
      'Состоит из повторов': 'Składa się z powtórzeń',
      'строчные': 'małe litery', 'заглавные': 'wielkie litery', 'цифры': 'cyfry', 'символы': 'symbole',
      'в': 'do', 'и': 'i',
      'января': 'stycznia', 'февраля': 'lutego', 'марта': 'marca', 'апреля': 'kwietnia', 'мая': 'maja', 'июня': 'czerwca',
      'июля': 'lipca', 'августа': 'sierpnia', 'сентября': 'września', 'октября': 'października', 'ноября': 'listopada', 'декабря': 'grudnia',
      'воскресенье': 'niedziela', 'понедельник': 'poniedziałek', 'вторник': 'wtorek', 'среда': 'środa', 'четверг': 'czwartek', 'пятница': 'piątek', 'суббота': 'sobota',
      'Закат': 'Zachód słońca', 'Океан': 'Ocean', 'Неон': 'Neon', 'Лес': 'Las', 'Лаванда': 'Lawenda', 'Огонь': 'Ogień', 'Радуга': 'Tęcza', 'Сияние': 'Poświata',
      'Найдено': 'Znaleziono', 'Раздел': 'Sekcja', 'Инструмент': 'Narzędzie', 'Пример ASCL': 'Przykład ASCL', 'Шаблон': 'Szablon',
      'Команда': 'Polecenie', 'Версия': 'Wersja', 'Команда палитры': 'Polecenie palety', 'текущая версия': 'bieżąca wersja',
      'Очистить блокнот?': 'Wyczyścić notatnik?', 'Загружено из браузера': 'Załadowano z przeglądarki',
      'Блокнот': 'Notatnik', 'блокнот': 'notatnik', 'таймер': 'timer', 'Таймер обратного отсчёта': 'Timer odliczania', 'Экранировать': 'Escapuj HTML', 'Раскодировать': 'Odkoduj HTML',
      'Зашифровать': 'Zaszyfruj', 'Расшифровать': 'Odszyfruj', 'В Морзе': 'Na Morse’a', 'Из Морзе': 'Z Morse’a',
      'Число → римское': 'Liczba → rzymska', 'Римское → число': 'Rzymska → liczba',
      'Введите запрос — поиск идёт по разделам, инструментам, примерам ASCL, шаблонам промптов, командам и API.': 'Wpisz zapytanie — szukamy w sekcjach, narzędziach, przykładach ASCL, szablonach promptów, poleceniach i API.',
      'Ничего не найдено. Попробуйте другой запрос.': 'Nic nie znaleziono. Spróbuj innego zapytania.',
      'Везде': 'Wszędzie', 'По сайту': 'Na stronie', 'В интернете (DuckDuckGo)': 'W internecie (DuckDuckGo)', 'Поиск по сайту и в интернете': 'Szukaj na stronie i w internecie',
      'В интернете · DuckDuckGo': 'W internecie · DuckDuckGo', 'Открыть в DuckDuckGo': 'Otwórz w DuckDuckGo', 'Ищу в DuckDuckGo…': 'Szukam w DuckDuckGo…',
      'Мгновенный ответ': 'Natychmiastowa odpowiedź', 'Открыть источник': 'Otwórz źródło',
      'Можно открыть полный поиск DuckDuckGo по кнопке выше.': 'Pełne wyszukiwanie DuckDuckGo możesz otworzyć przyciskiem powyżej.',
      'DuckDuckGo не вернул мгновенных ответов. Откройте полный поиск по кнопке выше.': 'DuckDuckGo nie zwrócił natychmiastowych odpowiedzi. Otwórz pełne wyszukiwanie przyciskiem powyżej.',
      'Глобальный поиск недоступен': 'Wyszukiwanie globalne jest niedostępne', 'DuckDuckGo не ответил вовремя': 'DuckDuckGo nie odpowiedział na czas',
      'Не удалось подключиться к DuckDuckGo': 'Nie udało się połączyć z DuckDuckGo', 'DuckDuckGo вернул не JSON': 'DuckDuckGo zwrócił nieprawidłowy JSON',
      'Ищет по разделам, вкладкам утилит, примерам ASCL, шаблонам промптов, командам палитры, версиям и файлам API. Глобальный поиск — через DuckDuckGo: мгновенные ответы, связанные темы и переход к полному поиску.': 'Szuka w sekcjach, zakładkach narzędzi, przykładach ASCL, szablonach promptów, poleceniach palety, wersjach i plikach API. Wyszukiwanie globalne przez DuckDuckGo: natychmiastowe odpowiedzi, powiązane tematy i link do pełnego wyszukiwania.',
      'Найти': 'Szukaj', 'Мне повезёт': 'Szczęśliwy traf', 'Сайт': 'Strona', 'Все разделы': 'Wszystkie sekcje', 'Все статьи': 'Wszystkie artykuły',
      'Статьи и руководства': 'Artykuły i poradniki', 'Статья не найдена': 'Nie znaleziono artykułu', 'Другие статьи': 'Inne artykuły',
      'Читать': 'Czytaj', 'Искать по сайту': 'Szukaj na stronie', 'Поиск по статьям…': 'Szukaj w artykułach…',
      'Что найти в Википедии?': 'Czego szukać w Wikipedii?', 'К поиску': 'Do wyszukiwania', 'Открыть в Википедии': 'Otwórz w Wikipedii',
      'Читать полностью в Википедии': 'Czytaj całość w Wikipedii', 'Статья из Википедии': 'Artykuł z Wikipedii',
      'Загружаю статью из Википедии…': 'Ładuję artykuł z Wikipedii…', 'Не удалось открыть статью': 'Nie udało się otworzyć artykułu',
      'Открыть поиск в Википедии': 'Otwórz wyszukiwanie w Wikipedii', 'Википедия': 'Wikipedia',
      'Генератор, шаблоны промптов, операции': 'Generator, szablony promptów, operacje',
      'Сглаживание, фильтры, палитра, ASCII': 'Wygładzanie, filtry, paleta, ASCII',
      '16 провайдеров, ключ в браузере, стиль текста': '16 dostawców, klucz w przeglądarce, styl tekstu',
      'Поиск и чтение статей на разных языках': 'Wyszukiwanie i czytanie artykułów w różnych językach',
      'Проверка надёжности, генератор, утечки': 'Sprawdzanie siły, generator, wycieki',
      'CSS-градиенты и экспорт в PNG': 'Gradienty CSS i eksport do PNG', '90+ языков, быстрые пары': '90+ języków, szybkie pary',
      'Выражения, функции, история': 'Wyrażenia, funkcje, historia', 'Сайт, DuckDuckGo и Википедия': 'Strona, DuckDuckGo i Wikipedia',
      'Цвет, JSON, даты, единицы, QR, шифры, таймер, блокнот': 'Kolor, JSON, daty, jednostki, QR, szyfry, timer, notatnik',
      'Что нового в 1.2.0, 1.1.0 и 1.0.0': 'Co nowego w 1.2.0, 1.1.0 i 1.0.0',
      'Поиск по сайту, интернету, Википедии и статьям…': 'Szukaj na stronie, w internecie, Wikipedii i artykułach…',
      'Поиск по сайту, интернету, Википедии и статьям — и все инструменты в одном месте': 'Szukaj na stronie, w internecie, Wikipedii i artykułach — wszystkie narzędzia w jednym miejscu',
      'Как пользоваться Nephro Hub': 'Jak korzystać z Nephro Hub', 'Поиск: сайт, DuckDuckGo и Википедия': 'Wyszukiwanie: strona, DuckDuckGo i Wikipedia',
      'ASCL: картинки кодом': 'ASCL: obrazy kodem', 'Нейросеть: 16 провайдеров и стиль текста': 'Czat AI: 16 dostawców i styl tekstu',
      'Пароли и безопасность': 'Hasła i bezpieczeństwo', 'Стиль текста и Markdown': 'Styl tekstu i Markdown',
      'Обзор': 'Przegląd', 'Безопасность': 'Bezpieczeństwo',
      'Жирный': 'Pogrubiony', 'Курсив': 'Kursywa', 'Жирный курсив': 'Pogrubiona kursywa', 'Жирный без засечек': 'Pogrubienie bezszeryfowe',
      'Курсив без засечек': 'Kursywa bezszeryfowa', 'Без засечек': 'Bezszeryfowy', 'Моноширинный': 'Monospace', 'Рукописный': 'Pismo odręczne',
      'Жирный рукописный': 'Pogrubione pismo odręczne', 'Готический': 'Gotyk', 'Жирный готический': 'Pogrubiony gotyk', 'Контурный': 'Kontur',
      'Капитель': 'Kapitaliki', 'В кружках': 'W kółkach', 'Широкий': 'Szeroki', 'ЗАГЛАВНЫЕ': 'WIELKIE LITERY',
      'Каждое Слово': 'Każde Słowo', 'Зачёркнутый': 'Przekreślony', 'Подчёркнутый': 'Podkreślony', 'С пробелами': 'Ze spacjami',
      'Вверх ногами': 'Do góry nogami', 'Markdown: жирный': 'Markdown: pogrubiony', 'Markdown: курсив': 'Markdown: kursywa',
      'Markdown: заголовок': 'Markdown: nagłówek', 'Markdown: цитата': 'Markdown: cytat', 'Markdown: код': 'Markdown: kod'
    }
  };

  // Ручные правки шаблонных переводов (по русскому шаблону с {0}, {1}…).
  const PATTERN_OVERRIDES = {
    en: {
      'Надёжность: {0} · {1}/5': 'Strength: {0} · {1}/5',
      'Надёжность: {0} · {1} бит': 'Strength: {0} · {1} bits',
      'Длина: {0} · алфавит: {1} символов · энтропия: {2} бит\n': 'Length: {0} · alphabet: {1} chars · entropy: {2} bits',
      'Символы: {0}\n': 'Character types: {0}',
      'Взлом перебором: {0} (оценка при 10 млрд попыток/с)': 'Brute force: {0} (estimate at 10 billion guesses/s)',
      'Слов в словаре: {0} · энтропия: {1} бит · такой пароль легко запомнить и трудно подобрать.': 'Dictionary words: {0} · entropy: {1} bits · easy to remember, hard to guess.',
      '⚠ Пароль найден в утечках {0} раз(а). Не используйте его — придумайте новый.': '⚠ Password found in breaches {0} time(s). Do not use it — create a new one.',
      'Сгенерировано 5 паролей по {0} символов. Нажмите «Скопировать», чтобы забрать все.': 'Generated 5 passwords of {0} characters. Click “Copy” to take them all.',
      'Сгенерировано 5 паролей по {0} символов ({1})': 'Generated 5 passwords of {0} characters ({1})',
      'Сгенерировано {0} чисел в диапазоне {1}…{2}{3}.': 'Generated {0} numbers in range {1}…{2}{3}.',
      'Брошено кубиков: {0}, сумма: {1}.': 'Rolled {0} dice, total: {1}.',
      'Всего: {0}{1} дн. {2} ч. {3} мин. {4} с. · ': 'Total: {0}{1} d {2} h {3} min {4} s · ',
      'миллисекунд: {0}': 'milliseconds: {0}',
      'Сгенерировано 5 паролей по {0} символов ({1})': 'Generated 5 passwords of {0} chars ({1})',
      'Надёжность: {0} · {1} бит': 'Strength: {0} · {1} bits',
      'Надёжность: {0} · {1}/5': 'Strength: {0} · {1}/5',
      'Пароль найден в утечках {0} раз(а). Не используйте его — придумайте новый.': 'Password found in breaches {0} time(s). Do not use it — create a new one.',
      'Готово: {0} слов · {1} предл. · порядок {2} · seed {3}  (впиши seed в поле и нажми ещё раз, чтобы повторить)': 'Done: {0} words · {1} sentences · order {2} · seed {3} (put seed in the field and click again to repeat)',
      'Текст сгенерирован: {0} слов, seed {1}': 'Text generated: {0} words, seed {1}',
      'Промпт собран: {0} символов, {1} строк': 'Prompt built: {0} characters, {1} lines',
      'Корпус загружен: {0} ({1} слов)': 'Corpus loaded: {0} ({1} words)',
      'Операция «{0}» применена: {1} → {2} символов': 'Operation “{0}” applied: {1} → {2} characters',
      'Фильтр применён: {0}': 'Filter applied: {0}',
      'Открыта картинка: {0} ({1}×{2})': 'Image opened: {0} ({1}×{2})',
      'Сглажено: сетка {0}×{1} → {2}×{3} px': 'Smoothed: grid {0}×{1} → {2}×{3} px',
      'Сетка: {0}×{1} ячеек (блок {2} px) → {3}×{4} px': 'Grid: {0}×{1} cells ({2} px block) → {3}×{4} px',
      'Bilateral на {0}×{1} может занять несколько секунд. Продолжить?': 'Bilateral on {0}×{1} may take a few seconds. Continue?',
      'Результат сохранён: {0} ({1})': 'Result saved: {0} ({1})',
      '3D: {0} — {1} вершин, {2} треугольников': '3D: {0} — {1} vertices, {2} triangles',
      'PNG {0}×{1} сохранён': 'PNG {0}×{1} saved',
      'Доступ запрещён (код {0}). Проверь API-ключ и его права.': 'Access denied (code {0}). Check the API key and its permissions.',
      'Сервис вернул ошибку {0}.': 'Service returned error {0}.',
      'Ошибка на стороне сервиса (код {0}). Попробуй ещё раз.': 'Service error (code {0}). Try again.',
      'Не удалось подключиться к {0}.\nПроверьте интернет-соединение и адрес сервиса. Если запрос блокирует браузер (CORS), выберите другой сервис.': 'Could not connect to {0}.\nCheck your internet connection and the service URL. If the browser blocks the request (CORS), choose another service.',
      'Сервис {0} не ответил вовремя. Увеличьте таймаут или попробуйте позже.': 'Service {0} did not respond in time. Increase the timeout or try again later.',
      'Ошибка сети при обращении к {0}: {1}': 'Network error contacting {0}: {1}',
      'Сервис {0} не ответил вовремя. Увеличьте таймаут или попробуйте позже.': 'Service {0} did not respond in time. Increase the timeout or try again later.',
      'Доступ запрещён (код {0}). Проверь API-ключ и его права.': 'Access denied (code {0}). Check the API key and its permissions.',
      'Символы: {0}\n': 'Character types: {0}',
      'Прописью   {0}': 'Long date  {0}',
      'Локально   {0} ({1})\n': 'Local      {0} ({1})',
      'Unix (с)   {0}\n': 'Unix (s)   {0}',
      'Unix (мс)  {0}\n': 'Unix (ms)  {0}',
      'День       {0}\n': 'Weekday    {0}',
      'Прописью   {0}': 'Long date  {0}',
      'ASCL: собрано {0}×{1} ячеек → {2}×{3} px ({4}, {5}){6}': 'ASCL: built {0}×{1} cells → {2}×{3} px ({4}, {5}){6}',
      'ASCL: картинка → код, {0} символов, {1}×{2} ячеек{3}': 'ASCL: image → code, {0} characters, {1}×{2} cells{3}',
      'Картинка → код: {0} символов, {1}×{2} ячеек{3}': 'Image → code: {0} characters, {1}×{2} cells{3}',
      'Код корректен: {0}×{1} ячеек → {2}×{3} px': 'Code is valid: {0}×{1} cells → {2}×{3} px',
      'OK · {0} символов{1}': 'OK · {0} characters{1}',
      'Файл {0}: {1} символов': 'File {0}: {1} characters',
      'Исходник: {0} · {1}×{2} px': 'Source: {0} · {1}×{2} px',
      'Исходник: {0} · {1}×{2} px': 'Source: {0} · {1}×{2} px',
      'Пример {0} · {1} символов': 'Example {0} · {1} characters',
      'Картинка «{0}» добавлена в сообщение как ASCL-код ({1} символов).': 'Image “{0}” added to the message as ASCL code ({1} characters).',
      'Картинка закодирована в ASCL: {0} символов': 'Image encoded as ASCL: {0} characters',
      'Текст → HEX: {0} байт': 'Text → HEX: {0} bytes',
      'Текст → двоичный код: {0} байт': 'Text → binary: {0} bytes',
      'Base64: {0} → {1} символов': 'Base64: {0} → {1} characters',
      'URL-кодирование: {0} → {1} символов': 'URL encoding: {0} → {1} characters',
      '{0} симв. · {1} слов': '{0} chars · {1} words',
      'Протокол   {0}\nХост       {1}\nИмя хоста  {2}\nПорт       {3}\n': 'Protocol   {0}\nHost       {1}\nHostname   {2}\nPort       {3}\n',
      'Путь       {0}\nЯкорь      {1}\nПараметров {2}': 'Path       {0}\nAnchor     {1}\nParams     {2}',
      'Длина: {0} · алфавит: {1} символов · энтропия: {2} бит\n': 'Length: {0} · alphabet: {1} chars · entropy: {2} bits'
    },
    pl: {
      'Надёжность: {0} · {1}/5': 'Hasło: {0} · {1}/5',
      'Надёжность: {0} · {1} бит': 'Hasło: {0} · {1} bitów',
      'Длина: {0} · алфавит: {1} символов · энтропия: {2} бит\n': 'Długość: {0} · alfabet: {1} znaków · entropia: {2} bitów',
      'Символы: {0}\n': 'Typy znaków: {0}',
      'Взлом перебором: {0} (оценка при 10 млрд попыток/с)': 'Zgadywanie brute force: {0} (szacunek przy 10 mld prób/s)',
      'Слов в словаре: {0} · энтропия: {1} бит · такой пароль легко запомнить и трудно подобрать.': 'Słowa w słowniku: {0} · entropia: {1} bitów · łatwe do zapamiętania, trudne do odgadnięcia.',
      '⚠ Пароль найден в утечках {0} раз(а). Не используйте его — придумайте новый.': '⚠ Hasło znaleziono w wyciekach {0} raz(y). Nie używaj go — wymyśl nowe.',
      'Сгенерировано 5 паролей по {0} символов. Нажмите «Скопировать», чтобы забрать все.': 'Wygenerowano 5 haseł po {0} znaków. Kliknij „Kopiuj”, aby skopiować wszystkie.',
      'Сгенерировано 5 паролей по {0} символов ({1})': 'Wygenerowano 5 haseł po {0} znaków ({1})',
      'Сгенерировано {0} чисел в диапазоне {1}…{2}{3}.': 'Wygenerowano {0} liczb w zakresie {1}…{2}{3}.',
      'Брошено кубиков: {0}, сумма: {1}.': 'Rzucono {0} kostkami, suma: {1}.',
      'Всего: {0}{1} дн. {2} ч. {3} мин. {4} с. · ': 'Razem: {0}{1} dni {2} godz. {3} min {4} s · ',
      'миллисекунд: {0}': 'milisekund: {0}',
      'Готово: {0} слов · {1} предл. · порядок {2} · seed {3}  (впиши seed в поле и нажми ещё раз, чтобы повторить)': 'Gotowe: {0} słów · {1} zdań · rząd {2} · seed {3} (wpisz seed w polu i kliknij ponownie, aby powtórzyć)',
      'Текст сгенерирован: {0} слов, seed {1}': 'Wygenerowano tekst: {0} słów, seed {1}',
      'Промпт собран: {0} символов, {1} строк': 'Prompt złożony: {0} znaków, {1} wierszy',
      'Корпус загружен: {0} ({1} слов)': 'Załadowano korpus: {0} ({1} słów)',
      'Операция «{0}» применена: {1} → {2} символов': 'Zastosowano operację „{0}”: {1} → {2} znaków',
      'Фильтр применён: {0}': 'Zastosowano filtr: {0}',
      'Открыта картинка: {0} ({1}×{2})': 'Otwarto obraz: {0} ({1}×{2})',
      'Сглажено: сетка {0}×{1} → {2}×{3} px': 'Wygładzono: siatka {0}×{1} → {2}×{3} px',
      'Сетка: {0}×{1} ячеек (блок {2} px) → {3}×{4} px': 'Siatka: {0}×{1} komórek (blok {2} px) → {3}×{4} px',
      'Bilateral на {0}×{1} может занять несколько секунд. Продолжить?': 'Bilateral na {0}×{1} może zająć kilka sekund. Kontynuować?',
      'Результат сохранён: {0} ({1})': 'Wynik zapisany: {0} ({1})',
      '3D: {0} — {1} вершин, {2} треугольников': '3D: {0} — {1} wierzchołków, {2} trójkątów',
      'PNG {0}×{1} сохранён': 'Zapisano PNG {0}×{1}',
      'Доступ запрещён (код {0}). Проверь API-ключ и его права.': 'Odmowa dostępu (kod {0}). Sprawdź klucz API i jego uprawnienia.',
      'Сервис вернул ошибку {0}.': 'Usługa zwróciła błąd {0}.',
      'Ошибка на стороне сервиса (код {0}). Попробуй ещё раз.': 'Błąd usługi (kod {0}). Spróbuj ponownie.',
      'Не удалось подключиться к {0}.\nПроверьте интернет-соединение и адрес сервиса. Если запрос блокирует браузер (CORS), выберите другой сервис.': 'Nie udało się połączyć z {0}.\nSprawdź połączenie z internetem i adres usługi. Jeśli przeglądarka blokuje żądanie (CORS), wybierz inną usługę.',
      'Сервис {0} не ответил вовремя. Увеличьте таймаут или попробуйте позже.': 'Usługa {0} nie odpowiedziała na czas. Zwiększ limit czasu lub spróbuj później.',
      'Ошибка сети при обращении к {0}: {1}': 'Błąd sieci podczas łączenia z {0}: {1}',
      'Прописью   {0}': 'Słownie    {0}',
      'Локально   {0} ({1})\n': 'Lokalnie   {0} ({1})',
      'Unix (с)   {0}\n': 'Unix (s)   {0}',
      'Unix (мс)  {0}\n': 'Unix (ms)  {0}',
      'День       {0}\n': 'Dzień      {0}',
      'ASCL: собрано {0}×{1} ячеек → {2}×{3} px ({4}, {5}){6}': 'ASCL: zbudowano {0}×{1} komórek → {2}×{3} px ({4}, {5}){6}',
      'ASCL: картинка → код, {0} символов, {1}×{2} ячеек{3}': 'ASCL: obraz → kod, {0} znaków, {1}×{2} komórek{3}',
      'Картинка → код: {0} символов, {1}×{2} ячеек{3}': 'Obraz → kod: {0} znaków, {1}×{2} komórek{3}',
      'Код корректен: {0}×{1} ячеек → {2}×{3} px': 'Kod poprawny: {0}×{1} komórek → {2}×{3} px',
      'OK · {0} символов{1}': 'OK · {0} znaków{1}',
      'Файл {0}: {1} символов': 'Plik {0}: {1} znaków',
      'Исходник: {0} · {1}×{2} px': 'Źródło: {0} · {1}×{2} px',
      'Пример {0} · {1} символов': 'Przykład {0} · {1} znaków',
      'Картинка «{0}» добавлена в сообщение как ASCL-код ({1} символов).': 'Obraz „{0}” dodano do wiadomości jako kod ASCL ({1} znaków).',
      'Картинка закодирована в ASCL: {0} символов': 'Obraz zakodowany w ASCL: {0} znaków',
      'Текст → HEX: {0} байт': 'Tekst → HEX: {0} bajtów',
      'Текст → двоичный код: {0} байт': 'Tekst → kod binarny: {0} bajtów',
      'Base64: {0} → {1} символов': 'Base64: {0} → {1} znaków',
      'URL-кодирование: {0} → {1} символов': 'Kodowanie URL: {0} → {1} znaków',
      '{0} симв. · {1} слов': '{0} znak. · {1} słów',
      'Протокол   {0}\nХост       {1}\nИмя хоста  {2}\nПорт       {3}\n': 'Protokół   {0}\nHost       {1}\nNazwa hosta {2}\nPort       {3}\n',
      'Путь       {0}\nЯкорь      {1}\nПараметров {2}': 'Ścieżka    {0}\nKotwica    {1}\nParametry  {2}',
      'Длина: {0} · алфавит: {1} символов · энтропия: {2} бит\n': 'Długość: {0} · alfabet: {1} znaków · entropia: {2} bitów'
    }
  };

  function loadLang() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && LANGS[saved]) return saved;
    } catch (e) { /* ignore */ }
    return 'ru';
  }

  let lang = loadLang();
  let applying = false;
  const textOrig = new Map();
  const lastText = new WeakMap();
  const attrOrig = new Map();      // element -> { attr: original }
  const lastAttr = new WeakMap();  // element -> { attr: applied }
  const metaOrig = new Map();      // meta element -> original content
  let titleOrig = null;
  let observer = null;

  const patterns = (DATA.patterns || []).map(p => {
    let re = null;
    try { re = new RegExp(p.src); } catch (e) { re = null; }
    return re ? { re, ru: p.ru || '', en: p.en || '', pl: p.pl || '' } : null;
  }).filter(Boolean);
  const EXTRA_PATTERNS = [
    { src: '^Надёжность: ([●○]+) (.+)$', ru: 'Надёжность: {0} {1}', en: 'Strength: {0} {1}', pl: 'Hasło: {0} {1}' },
    { src: '^Надёжность: (.+?) · (.+?) бит$', ru: 'Надёжность: {0} · {1} бит',
      en: 'Strength: {0} · {1} bits', pl: 'Hasło: {0} · {1} bitów' },
    { src: '^Длина: (.+?) · алфавит: (.+?) символов$', ru: 'Длина: {0} · алфавит: {1} символов',
      en: 'Length: {0} · alphabet: {1} chars', pl: 'Długość: {0} · alfabet: {1} znaków' },
    { src: '^(\\d+) слов$', ru: '{0} слов', en: '{0} words', pl: '{0} słów' },
    { src: '^Сгенерировано 5 паролей по (.+?) символов\\. Нажмите «Скопировать», чтобы забрать все\\.$',
      ru: 'Сгенерировано 5 паролей по {0} символов. Нажмите «Скопировать», чтобы забрать все.',
      en: 'Generated 5 passwords of {0} characters. Click “Copy” to take them all.',
      pl: 'Wygenerowano 5 haseł po {0} znaków. Kliknij „Kopiuj”, aby skopiować wszystkie.' },
    { src: '^Сгенерировано 5 паролей по (\\d+) символов$', ru: 'Сгенерировано 5 паролей по {0} символов',
      en: 'Generated 5 passwords of {0} characters', pl: 'Wygenerowano 5 haseł po {0} znaków' },
    { src: '^Пароль найден в утечках: (.+)$', ru: 'Пароль найден в утечках: {0}',
      en: 'Password found in breaches: {0}', pl: 'Hasło znaleziono w wyciekach: {0}' },
    { src: '^Сгенерировано (.+?) чисел в диапазоне (.+?)…(.+?)( \\(без повторов\\))?\\.$',
      ru: 'Сгенерировано {0} чисел в диапазоне {1}…{2}{3}.',
      en: 'Generated {0} numbers in range {1}…{2}{3}.', pl: 'Wygenerowano {0} liczb w zakresie {1}…{2}{3}.' },
    { src: '^Кубики брошены: (.+)$', ru: 'Кубики брошены: {0}', en: 'Dice rolled: {0}', pl: 'Rzucono kostkami: {0}' },
    { src: '^Список перемешан: (.+?) строк$', ru: 'Список перемешан: {0} строк', en: 'List shuffled: {0} lines', pl: 'Lista przetasowana: {0} wierszy' },
    { src: '^Выбрано элементов: (.+)$', ru: 'Выбрано элементов: {0}', en: 'Selected items: {0}', pl: 'Wybrano elementów: {0}' },
    { src: '^Unix \\(с\\)\\s+(.+)$', ru: 'Unix (с)   {0}', en: 'Unix (s)   {0}', pl: 'Unix (s)   {0}' },
    { src: '^Unix \\(мс\\)\\s+(.+)$', ru: 'Unix (мс)  {0}', en: 'Unix (ms)  {0}', pl: 'Unix (ms)  {0}' },
    { src: '^Локально\\s+(.+)$', ru: 'Локально   {0}', en: 'Local      {0}', pl: 'Lokalnie   {0}' },
    { src: '^UTC\\s+(.+)$', ru: 'UTC        {0}', en: 'UTC        {0}', pl: 'UTC        {0}' },
    { src: '^День\\s+(.+)$', ru: 'День       {0}', en: 'Weekday    {0}', pl: 'Dzień      {0}' },
    { src: '^Прописью\\s+(.+)$', ru: 'Прописью   {0}', en: 'Long date  {0}', pl: 'Słownie    {0}' },
    { src: '^([−-]?)(.+?) дн\\. (.+?) ч\\. (.+?) мин\\. (.+?) с\\.$', ru: '{0}{1} дн. {2} ч. {3} мин. {4} с.',
      en: '{0}{1} d {2} h {3} min {4} s', pl: '{0}{1} dni {2} godz. {3} min {4} s' },
    { src: '^Всего: (.*?)(\\d+) дн\\. (\\d+) ч\\. (\\d+) мин\\. (\\d+) с\\. · миллисекунд: (.+)$',
      ru: 'Всего: {0}{1} дн. {2} ч. {3} мин. {4} с. · миллисекунд: {5}',
      en: 'Total: {0}{1} d {2} h {3} min {4} s · milliseconds: {5}',
      pl: 'Razem: {0}{1} dni {2} godz. {3} min {4} s · milisekund: {5}' },
    { src: '^миллисекунд: (.+)$', ru: 'миллисекунд: {0}', en: 'milliseconds: {0}', pl: 'milisekund: {0}' },
    { src: '^(.+?) сек$', ru: '{0} сек', en: '{0} sec', pl: '{0} s' },
    { src: '^(.+?) мин$', ru: '{0} мин', en: '{0} min', pl: '{0} min' },
    { src: '^(.+?) ч$', ru: '{0} ч', en: '{0} h', pl: '{0} godz.' },
    { src: '^(.+?) дн$', ru: '{0} дн', en: '{0} d', pl: '{0} dni' },
    { src: '^(.+?) лет$', ru: '{0} лет', en: '{0} yr', pl: '{0} lat' },
    { src: '^(.+?) тыс\\. лет$', ru: '{0} тыс. лет', en: '{0} thousand yr', pl: '{0} tys. lat' },
    { src: '^(.+?) млн лет$', ru: '{0} млн лет', en: '{0} million yr', pl: '{0} mln lat' },
    { src: '^(.+?) (.+?) (.+?) г\\.$', ru: '{0} {1} {2} г.', en: '{0} {1} {2}', pl: '{0} {1} {2}' },
    { src: '^Протокол\\s+(.+)$', ru: 'Протокол   {0}', en: 'Protocol   {0}', pl: 'Protokół   {0}' },
    { src: '^Хост\\s+(.+)$', ru: 'Хост       {0}', en: 'Host       {0}', pl: 'Host       {0}' },
    { src: '^Имя хоста\\s+(.+)$', ru: 'Имя хоста  {0}', en: 'Hostname   {0}', pl: 'Nazwa hosta {0}' },
    { src: '^Порт\\s+(.+)$', ru: 'Порт       {0}', en: 'Port       {0}', pl: 'Port       {0}' },
    { src: '^Путь\\s+(.+)$', ru: 'Путь       {0}', en: 'Path       {0}', pl: 'Ścieżka    {0}' },
    { src: '^Якорь\\s+(.+)$', ru: 'Якорь      {0}', en: 'Anchor     {0}', pl: 'Kotwica    {0}' },
    { src: '^Параметров\\s+(.+)$', ru: 'Параметров {0}', en: 'Params     {0}', pl: 'Parametry  {0}' },
    { src: '^Подпись: (.+)$', ru: 'Подпись: {0}', en: 'Signature: {0}', pl: 'Podpis: {0}' },
    { src: '^Выдан \\(iat\\): (.+)$', ru: 'Выдан (iat): {0}', en: 'Issued (iat): {0}', pl: 'Wydano (iat): {0}' },
    { src: '^Действует с \\(nbf\\): (.+)$', ru: 'Действует с (nbf): {0}', en: 'Not before (nbf): {0}', pl: 'Ważne od (nbf): {0}' },
    { src: '^Истекает \\(exp\\): (.+)$', ru: 'Истекает (exp): {0}', en: 'Expires (exp): {0}', pl: 'Wygasa (exp): {0}' },
    { src: '^Перейти: (.+)$', ru: 'Перейти: {0}', en: 'Go to: {0}', pl: 'Przejdź do: {0}' },
    { src: '^Пресет «(.+)»$', ru: 'Пресет «{0}»', en: 'Preset “{0}”', pl: 'Preset „{0}”' },
    { src: '^Пресет: (.+)$', ru: 'Пресет: {0}', en: 'Preset: {0}', pl: 'Preset: {0}' },
    { src: '^(.+?) — скопировать$', ru: '{0} — скопировать', en: '{0} — copy', pl: '{0} — kopiuj' },
    { src: '^Вписать · (.+)$', ru: 'Вписать · {0}', en: 'Fit · {0}', pl: 'Dopasuj · {0}' },
    { src: '^Нейросеть · (.+)$', ru: 'Нейросеть · {0}', en: 'AI · {0}', pl: 'AI · {0}' },
    { src: '^✓ Определён язык: (.+?) · (Google Translate|MyMemory) · (.+?) мс$',
      ru: '✓ Определён язык: {0} · {1} · {2} мс', en: '✓ Detected language: {0} · {1} · {2} ms', pl: '✓ Wykryty język: {0} · {1} · {2} ms' },
    { src: '^Перевод готов: (.+?) → (.+)$', ru: 'Перевод готов: {0} → {1}', en: 'Translation complete: {0} → {1}', pl: 'Tłumaczenie gotowe: {0} → {1}' },
    { src: '^HEX → текст: (.+?) символов$', ru: 'HEX → текст: {0} символов', en: 'HEX → text: {0} characters', pl: 'HEX → tekst: {0} znaków' },
    { src: '^Двоичный код → текст: (.+?) символов$', ru: 'Двоичный код → текст: {0} символов', en: 'Binary → text: {0} characters', pl: 'Kod binarny → tekst: {0} znaków' },
    { src: '^Base64 декодирован: (.+?) символов$', ru: 'Base64 декодирован: {0} символов', en: 'Base64 decoded: {0} characters', pl: 'Base64 zdekodowano: {0} znaków' },
    { src: '^JSON отформатирован: (.+?) символов$', ru: 'JSON отформатирован: {0} символов', en: 'JSON formatted: {0} characters', pl: 'JSON sformatowany: {0} znaków' },
    { src: '^JSON сжат: (.+?) символов$', ru: 'JSON сжат: {0} символов', en: 'JSON minified: {0} characters', pl: 'JSON zminifikowany: {0} znaków' },
    { src: '^Контраст (.+?) : 1$', ru: 'Контраст {0} : 1', en: 'Contrast {0} : 1', pl: 'Kontrast {0} : 1' },
    { src: '^· (.+?) ✓ отлично читается$', ru: '· {0} ✓ отлично читается', en: '· {0} ✓ excellent readability', pl: '· {0} ✓ doskonała czytelność' },
    { src: '^· (.+?) ✓ читается хорошо$', ru: '· {0} ✓ читается хорошо', en: '· {0} ✓ good readability', pl: '· {0} ✓ dobra czytelność' },
    { src: '^· (.+?) ✓, для мелкого мало$', ru: '· {0} ✓, для мелкого мало', en: '· {0} ✓, too low for small text', pl: '· {0} ✓, za mało dla małego tekstu' },
    { src: '^· ✕ плохо читается — увеличь контраст$', ru: '· ✕ плохо читается — увеличь контраст', en: '· ✕ poor readability — increase contrast', pl: '· ✕ słaba czytelność — zwiększ kontrast' },
    { src: '^Порог WCAG AA — 4\\.5 : 1, AAA — 7 : 1\\.$', ru: 'Порог WCAG AA — 4.5 : 1, AAA — 7 : 1.',
      en: 'WCAG AA threshold — 4.5 : 1, AAA — 7 : 1.', pl: 'Próg WCAG AA — 4.5 : 1, AAA — 7 : 1.' },
    { src: '^Символов: (\\d+) · слов: (\\d+) · строк: (\\d+)$', ru: 'Символов: {0} · слов: {1} · строк: {2}',
      en: 'Characters: {0} · words: {1} · lines: {2}', pl: 'Znaki: {0} · słowa: {1} · wiersze: {2}' },
    { src: '^Сохранено в (.+)$', ru: 'Сохранено в {0}', en: 'Saved at {0}', pl: 'Zapisano o {0}' },
    { src: '^Круг (\\d+)$', ru: 'Круг {0}', en: 'Lap {0}', pl: 'Okrążenie {0}' },
    { src: '^Клавиша: (.+)$', ru: 'Клавиша: {0}', en: 'Key: {0}', pl: 'Klawisz: {0}' },
    { src: '^Символов: (.+?) · слов: (.+?) · уникальных: (.+?) · предложений: (.+?) · абзацев: (.+?) · строк: (.+?) · чтение: (.+?) · ~токенов: (.+)$',
      ru: 'Символов: {0} · слов: {1} · уникальных: {2} · предложений: {3} · абзацев: {4} · строк: {5} · чтение: {6} · ~токенов: {7}',
      en: 'Characters: {0} · words: {1} · unique: {2} · sentences: {3} · paragraphs: {4} · lines: {5} · reading: {6} · ~tokens: {7}',
      pl: 'Znaki: {0} · słowa: {1} · unikalne: {2} · zdania: {3} · akapity: {4} · wiersze: {5} · czytanie: {6} · ~tokeny: {7}' },
    { src: '^DuckDuckGo вернул ошибку (\\d+)$', ru: 'DuckDuckGo вернул ошибку {0}',
      en: 'DuckDuckGo returned error {0}', pl: 'DuckDuckGo zwrócił błąd {0}' },
    { src: '^Википедия: найдено (\\d+)$', ru: 'Википедия: найдено {0}',
      en: 'Wikipedia: found {0}', pl: 'Wikipedia: znaleziono {0}' }
  ].map(p => { try { return { re: new RegExp(p.src), ru: p.ru, en: p.en, pl: p.pl }; } catch (e) { return null; } }).filter(Boolean);
  patterns.unshift(...EXTRA_PATTERNS);
  const patternOverrideByRu = PATTERN_OVERRIDES;
  for (const l of ['en', 'pl']) {
    const norm = {};
    for (const k of Object.keys(patternOverrideByRu[l] || {})) norm[k.trim()] = patternOverrideByRu[l][k];
    patternOverrideByRu[l] = norm;
  }

  function patternTemplate(p) {
    const key = (p.ru || '').trim();
    const ov = patternOverrideByRu[lang] && patternOverrideByRu[lang][key];
    if (ov) return ov;
    return p[lang] || p.en || p.ru;
  }

  function lookupExact(core) {
    const ov = OVERRIDES[lang] && OVERRIDES[lang][core];
    if (ov != null) return ov;
    const dict = DATA[lang] || {};
    if (Object.prototype.hasOwnProperty.call(dict, core)) return dict[core];
    return null;
  }

  function applyPattern(p, m, depth) {
    const tmpl = patternTemplate(p);
    return tmpl.replace(/\{(\d+)\}/g, (_, idx) => {
      const g = m[Number(idx) + 1];
      if (g == null) return '';
      const gm = /^(\s*)([\s\S]*?)(\s*)$/.exec(g);
      if (!gm || !gm[2] || !CYR.test(gm[2]) || (depth || 0) > 3) return g;
      return gm[1] + translateSingle(gm[2], (depth || 0) + 1) + gm[3];
    });
  }

  function translateSingle(core, depth) {
    if (!core || !CYR.test(core)) return core;
    if (lang === 'ru') return core;
    // заголовок вкладки браузера: «Раздел — NEPHRO HUB»
    if (core.endsWith(' — NEPHRO HUB')) {
      const head = core.slice(0, -' — NEPHRO HUB'.length);
      return translateSingle(head, depth) + ' — NEPHRO HUB';
    }
    const exact = lookupExact(core);
    if (exact != null) return exact;
    for (const p of patterns) {
      const m = p.re.exec(core);
      if (!m) continue;
      return applyPattern(p, m, depth);
    }
    if ((depth || 0) > 3) return core;
    // маркеры списков/статусов: «✕ …», «✓ …», «· …», «⚠ …»
    let m = /^([✕✓⚠·•→←▲▼★☆])\s+([\s\S]+)$/.exec(core);
    if (m) {
      const rest = translateSingle(m[2], (depth || 0) + 1);
      if (rest !== m[2]) return m[1] + ' ' + rest;
    }
    // «Подпись: значение» — переводим левую и правую части отдельно
    m = /^([^:\n]{1,48}):\s+([\s\S]+)$/.exec(core);
    if (m) {
      const left = translateSingle(m[1], (depth || 0) + 1);
      const right = translateSingle(m[2], (depth || 0) + 1);
      if (left !== m[1] || right !== m[2]) return left + ': ' + right;
    }
    // «Миллиметры (mm)» — подпись с обозначением в скобках
    m = /^([\s\S]+?) \(([A-Za-z0-9_.+-]{1,10})\)$/.exec(core);
    if (m) {
      const left = translateSingle(m[1], (depth || 0) + 1);
      if (left !== m[1]) return left + ' (' + m[2] + ')';
    }
    // длительность: «1 дн. 2 ч. 3 мин. 4 с.»
    if (/^[−-]?(?:\d+(?:[.,]\d+)?\s*(?:дн\.|ч\.|мин\.|с\.)(?:\s+|$))+$/.test(core)) {
      const units = lang === 'pl' ? { 'дн.': 'dni', 'ч.': 'godz.', 'мин.': 'min', 'с.': 's' }
        : { 'дн.': 'd', 'ч.': 'h', 'мин.': 'min', 'с.': 's' };
      return core.replace(/(\d+(?:[.,]\d+)?)\s*(дн\.|ч\.|мин\.|с\.)/g, (all, num, u) => {
        if (lang === 'pl' && u === 'дн.' && num === '1') return '1 dzień';
        return num + ' ' + units[u];
      });
    }
    return core;
  }

  function translateCore(core, depth) {
    if (!core || lang === 'ru' || !CYR.test(core)) return core;
    if (core.indexOf('\n') >= 0) {
      const exact = lookupExact(core);
      if (exact != null) return exact;
      for (const p of patterns) {
        if (p.ru.indexOf('\n') < 0) continue;
        const m = p.re.exec(core);
        if (m) return applyPattern(p, m, depth);
      }
      let changed = false;
      const out = core.split('\n').map(line => {
        const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(line);
        if (!m || !m[2] || !CYR.test(m[2])) return line;
        const tr = translateSingle(m[2], depth);
        if (tr !== m[2]) { changed = true; return m[1] + tr + m[3]; }
        return line;
      });
      if (changed) return out.join('\n');
    }
    return translateSingle(core, depth);
  }

  function t(text) {
    if (text == null) return '';
    text = String(text);
    if (lang === 'ru') return text;
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
    if (!m || !m[2]) return text;
    return m[1] + translateCore(m[2]) + m[3];
  }

  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'PRE', 'CODE', 'KBD', 'SVG', 'CANVAS']);
  const SKIP_SELECTOR = '[data-no-i18n], .no-i18n, .msg.user .body, .msg.bot .body, .msg .body pre, .msg .body code';
  function isSkipped(el) {
    if (!el || el.nodeType !== 1) return false;
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.closest && el.closest(SKIP_SELECTOR)) return true;
    return false;
  }

  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

  function applyTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    const parent = node.parentElement;
    if (parent && isSkipped(parent)) return;
    if (node === titleOrigNode()) { /* handled below too */ }
    let orig = textOrig.get(node);
    const cur = node.nodeValue;
    if (orig == null) {
      orig = cur;
      textOrig.set(node, orig);
    } else if (cur !== lastText.get(node) && cur !== orig) {
      // приложение записало новую русскую строку — запоминаем её как оригинал
      orig = cur;
      textOrig.set(node, orig);
    }
    if (!CYR.test(orig)) return;
    const next = lang === 'ru' ? orig : t(orig);
    if (cur !== next) {
      node.nodeValue = next;
      lastText.set(node, next);
    } else {
      lastText.set(node, next);
    }
  }

  function titleOrigNode() {
    const tEl = document.querySelector('title');
    return tEl ? tEl.firstChild : null;
  }

  function applyElementAttrs(el) {
    if (!el || el.nodeType !== 1 || isSkipped(el)) return;
    let map = attrOrig.get(el);
    let lastMap = lastAttr.get(el);
    for (const attr of ATTRS) {
      const val = el.getAttribute(attr);
      if (val == null) continue;
      if (!map) { map = {}; attrOrig.set(el, map); }
      let orig = map[attr];
      if (orig == null) { orig = val; map[attr] = orig; }
      else if (!lastMap || val !== lastMap[attr]) {
        if (val !== orig) { orig = val; map[attr] = orig; }
      }
      if (!CYR.test(orig)) continue;
      const next = lang === 'ru' ? orig : t(orig);
      if (val !== next) {
        el.setAttribute(attr, next);
        if (!lastMap) { lastMap = {}; lastAttr.set(el, lastMap); }
        lastMap[attr] = next;
      } else if (!lastMap) { lastMap = {}; lastAttr.set(el, lastMap); lastMap[attr] = next; }
      else lastMap[attr] = next;
    }
  }

  function walk(node) {
    if (!node) return;
    if (node.nodeType === 3) { applyTextNode(node); return; }
    if (node.nodeType !== 1) return;
    if (node.tagName === 'META') {
      const name = (node.getAttribute('name') || '').toLowerCase();
      if (name === 'description' || name === 'og:description') {
        const cur = node.getAttribute('content') || '';
        let orig = metaOrig.get(node);
        if (orig == null) { orig = cur; metaOrig.set(node, orig); }
        if (CYR.test(orig)) {
          const next = lang === 'ru' ? orig : t(orig);
          if (cur !== next) node.setAttribute('content', next);
        }
      }
      return;
    }
    if (isSkipped(node)) return;
    applyElementAttrs(node);
    for (let c = node.firstChild; c; c = c.nextSibling) walk(c);
  }

  function onMutations(muts) {
    if (applying) return;
    applying = true;
    try {
      for (const m of muts) {
        if (m.type === 'characterData') {
          const node = m.target;
          if (node.nodeType === 3) {
            if (node.nodeValue !== lastText.get(node)) applyTextNode(node);
          }
        } else if (m.type === 'attributes') {
          applyElementAttrs(m.target);
        } else if (m.type === 'childList') {
          for (const n of m.addedNodes) walk(n);
        }
      }
    } finally { applying = false; }
  }

  function applyAll() {
    applying = true;
    try {
      // prune disconnected nodes
      for (const node of Array.from(textOrig.keys())) {
        if (!node.isConnected) textOrig.delete(node);
        else applyTextNode(node);
      }
      for (const el of Array.from(attrOrig.keys())) {
        if (!el.isConnected) attrOrig.delete(el);
        else applyElementAttrs(el);
      }
      for (const el of Array.from(metaOrig.keys())) {
        if (!el.isConnected) metaOrig.delete(el);
      }
      walk(document.documentElement);
    } finally { applying = false; }
  }

  function updateButtons() {
    document.querySelectorAll('#langSwitch .lang-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.lang === lang);
    });
  }

  function setLang(next) {
    if (!LANGS[next]) next = 'ru';
    lang = next;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) { /* ignore */ }
    document.documentElement.lang = lang === 'ru' ? 'ru' : lang;
    updateButtons();
    applyAll();
    try { window.dispatchEvent(new CustomEvent('nephro:lang', { detail: lang })); } catch (e) { /* ignore */ }
    return lang;
  }

  function init() {
    document.documentElement.lang = lang === 'ru' ? 'ru' : lang;
    updateButtons();
    applyAll();
    observer = new MutationObserver(onMutations);
    observer.observe(document.documentElement, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ATTRS.concat(['content'])
    });
  }

  NS.I18N = {
    LANGS,
    t,
    setLang,
    get lang() { return lang; },
    refresh: applyAll,
    _translateCore: translateCore
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);

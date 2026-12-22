"""Генерация и обработка текста без интернета.

* цепь Маркова (обучается на любом корпусе, есть встроенный русский корпус);
* «Промпт-кузница»: шаблоны промптов для нейросетей;
* инструменты текста: статистика, частоты, регистры, чистка, переименование.
"""
from __future__ import annotations

import random
import re
from collections import Counter, defaultdict
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

# --------------------------------------------------------------------------- #
#  Встроенный корпус: чтобы генератор работал сразу, без загрузки файлов
# --------------------------------------------------------------------------- #
BUILTIN_CORPUS = """\
Нейронная сеть не думает так, как думает человек. Она ищет закономерности в данных и учится на ошибках.
Каждый нейрон получает сигнал, взвешивает его и передаёт дальше. Тысячи простых операций складываются в сложное поведение.
В почке человека миллион нефронов. Каждый нефрон фильтрует кровь и возвращает телу чистоту и равновесие.
Хороший инструмент берёт разрозненные данные и превращает их в понятный результат.
Текст — это тоже поток сигналов. Слова идут друг за другом, и вероятность следующего слова зависит от предыдущих.
Цепь Маркова запоминает, какие слова чаще всего встречаются рядом, и собирает из них новые фразы.
Чем больше порядок цепи, тем длиннее запоминается контекст и тем связнее получается речь.
Но у любой модели есть предел. Она повторяет ритм и стиль корпуса, а не создаёт новое знание из воздуха.
Хороший промпт похож на хороший чертёж. В нём есть роль, задача, контекст, ограничения и формат ответа.
Если попросить нейросеть нарисовать картинку текстом, она может описать каждый пиксель явно.
Так работает ASCL — язык, в котором изображение записано строками символов, как стихотворение или таблица.
Компилятор читает цвета, собирает сетку и сохраняет настоящий PNG. Нейросеть рисует кодом, а студия показывает результат.
Пиксель-арт часто выглядит грубым, если увеличить его простым растягиванием. Края остаются ступенчатыми и резкими.
Сглаживание убирает лестницу, подбирает мягкие переходы и сохраняет форму предмета.
Сначала рисунок уменьшают до честной сетки, затем увеличивают с хорошим фильтром и лёгкой мягкостью.
После этого персонаж выглядит так, будто его нарисовали аккуратно и с любовью, а не собрали из квадратных кубиков.
Объём тоже рождается из простых форм. Куб, сфера, тор и цилиндр — строительные блоки любого трёхмерного мира.
Торический узел закручивается в петлю и показывает, как простая формула создаёт красоту.
Суперформа меняет показатели степени и превращает шар в звезду, цветок или гладкую каплю.
Ландшафт строится из шума: несколько слоёв случайных высот дают горы, долины и плато.
Рельеф можно сделать из обычной картинки. Яркость пикселя становится высотой, и плоский рисунок поднимается над столом.
Модель сохраняется в OBJ, STL, PLY или GLTF. Формат GLTF понимают браузеры и игровые движки.
Нейросеть тоже понимает формы. Ей можно показать картинку в виде кода или описать объект словами.
В разделе «Нейросеть» можно подключить OpenAI, OpenRouter, Groq, DeepSeek или Gemini по API-ключу. Ключ хранится только в браузере и отправляется выбранному сервису.
Ответы приходят по мере генерации, слово за словом, и складываются в аккуратную строку.
Если модель нарисовала ASCL-код, программа найдёт его в ответе и откроет в разделе ASCL.
Инструменты помогают разобраться с цветом, палитрой, кодировками и данными. Конвертер цветов переводит HEX в RGB и обратно.
Гармония подбирает соседние и контрастные оттенки. Проверка контраста подсказывает, удобно ли читать текст на фоне.
Палитру можно вытащить из картинки и использовать в новом рисунке или в модели.
Пароли и UUID генерируются из криптостойкого источника случайности. Надёжность пароля можно проверить по энтропии и по базе утечек. Градиент собирается в CSS и сохраняется картинкой. Переводчик помогает понять текст на другом языке. JSON аккуратно форматируется и проверяется.
Иногда полезно просто написать случайное имя для модели, проекта или персонажа. Генератор имён смешивает прилагательные и существительные.
Хороший инструмент не мешает работать. Он держит нужные функции рядом, помнит настройки и быстро отвечает на действия.
Ты открываешь картинку, сглаживаешь её, собираешь ASCL-код, экспортируешь трёхмерную модель и просишь нейросеть дополнить идею.
Всё это собрано в одном приложении — Nephro Studio.
"""

# --------------------------------------------------------------------------- #
#  Токенизация и детокенизация
# --------------------------------------------------------------------------- #
TOKEN_RE = re.compile(
    r"[A-Za-zА-Яа-яЁё0-9]+(?:['’\-][A-Za-zА-Яа-яЁё0-9]+)*"
    r"|[.,!?;:…—–()\"«»]"
)
SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?…])\s+")
SENTENCE_END = ".!?…"
NO_SPACE_BEFORE = set(".,!?;:…)]»”")
NO_SPACE_AFTER = set("([«„“")
STOPWORDS_RU = set(
    """и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему теперь когда даже ну вдруг ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет ж тогда кто этот того потому этого какой совсем ним здесь эту сказать всех никогда сегодня можно при наконец два об другой хоть после над больше тот через эти нас про всего них какая много разве сказал три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более всегда конечно всю между""".split()
)
ASCII_SUB = str.maketrans({
    "“": '"', "”": '"', "„": '"', "«": '"', "»": '"', "’": "'", "‘": "'",
})


def tokenize(text: str) -> List[str]:
    """Слова и знаки препинания, регистр сохраняется."""
    return TOKEN_RE.findall(text.replace("\u00a0", " "))


def detokenize(tokens: Sequence[str]) -> str:
    """Собирает токены обратно в читаемый текст."""
    out: List[str] = []
    prev = ""
    for tok in tokens:
        if not out:
            out.append(tok)
        elif tok in NO_SPACE_BEFORE:
            out.append(tok)
        elif tok == "—" or prev == "—":
            out.append(" " + tok)
        elif prev in NO_SPACE_AFTER:
            out.append(tok)
        else:
            out.append(" " + tok)
        prev = tok
    text = "".join(out)
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"\s+([,.;:!?…])", r"\1", text)
    text = re.sub(r"([(«])\s+", r"\1", text)
    return text


def _sentence_starts(text: str) -> List[List[str]]:
    starts: List[List[str]] = []
    for sent in SENTENCE_SPLIT_RE.split(text.strip()):
        toks = tokenize(sent)
        if toks:
            starts.append(toks)
    return starts


# --------------------------------------------------------------------------- #
#  Цепь Маркова
# --------------------------------------------------------------------------- #
class MarkovModel:
    """Цепь Маркова по токенам: порядок 1..5."""

    def __init__(self, order: int = 2) -> None:
        self.order = max(1, min(6, int(order)))
        self.transitions: Dict[Tuple[str, ...], Counter] = defaultdict(Counter)
        self.start_keys: List[Tuple[str, ...]] = []

    def fit(self, text: str) -> "MarkovModel":
        tokens = tokenize(text)
        n = self.order
        if len(tokens) <= n:
            return self
        for i in range(len(tokens) - n):
            key = tuple(tokens[i:i + n])
            self.transitions[key][tokens[i + n]] += 1
        seen = set()
        for sent in _sentence_starts(text):
            if len(sent) > n:
                key = tuple(sent[:n])
                if key in self.transitions and key not in seen:
                    seen.add(key)
                    self.start_keys.append(key)
        if not self.start_keys:
            self.start_keys = [k for k in self.transitions.keys()]
        return self

    @property
    def ready(self) -> bool:
        return bool(self.transitions and self.start_keys)

    def _pick_next(self, key: Tuple[str, ...], rng: random.Random) -> Optional[str]:
        counter = self.transitions.get(key)
        if not counter:
            return None
        items = list(counter.items())
        total = sum(w for _, w in items)
        r = rng.uniform(0, total)
        acc = 0.0
        for tok, w in items:
            acc += w
            if r <= acc:
                return tok
        return items[-1][0]

    def _sentence_once(self, rng: random.Random, target: int) -> List[str]:
        n = self.order
        key = rng.choice(self.start_keys)
        tokens = list(key)
        min_len = max(4, int(target * 0.7))
        hard_cap = max(target + 10, int(target * 1.8))
        visits: Counter = Counter()
        while len(tokens) < hard_cap:
            visits[key] += 1
            if visits[key] > 8:
                break
            nxt = self._pick_next(key, rng)
            if nxt is None:
                break
            tokens.append(nxt)
            if len(tokens) >= min_len and nxt[-1] in SENTENCE_END and nxt not in ("...",):
                break
            key = tuple(tokens[-n:])
        # убираем висящие знаки препинания в конце
        while tokens and tokens[-1] in ",;:—-(":
            tokens.pop()
        if tokens and tokens[-1][-1] not in SENTENCE_END:
            tokens.append(".")
        if tokens:
            tokens[0] = _capitalize_first(tokens[0])
        return tokens

    def _sentence(self, rng: random.Random, target: int) -> List[str]:
        """Одна фраза нужной длины: несколько попыток, чтобы попасть в целевой размер."""
        best: Optional[List[str]] = None
        best_err = 1e9
        for _ in range(4):
            cand = self._sentence_once(rng, target)
            if len(cand) < 3:
                continue
            err = abs(len(cand) - target)
            if err < best_err:
                best, best_err = cand, err
            if target * 0.7 <= len(cand) <= target * 1.45:
                return cand
        return best or []

    def generate(self, words: int = 80, sentences: int = 1, seed: Optional[int] = None) -> str:
        if not self.ready:
            return ""
        rng = random.Random(seed)
        words = max(8, min(2000, int(words)))
        sentences = max(1, min(20, int(sentences)))
        target = max(6, words // sentences)
        parts: List[str] = []
        guard = 0
        while len(parts) < sentences and guard < sentences * 6:
            guard += 1
            sent = detokenize(self._sentence(rng, target))
            if sent and sent not in parts:
                parts.append(sent)
        return " ".join(parts)


def _capitalize_first(tok: str) -> str:
    for i, ch in enumerate(tok):
        if ch.isalpha():
            return tok[:i] + ch.upper() + tok[i + 1:]
    return tok


def generate_text(
    corpus: str = "",
    *,
    words: int = 80,
    order: int = 2,
    seed: Optional[int] = None,
    sentences: int = 1,
    include_builtin: bool = True,
) -> Tuple[str, Optional[int]]:
    """Генерирует текст цепью Маркова.

    Возвращает (текст, использованный_seed). Если корпус пуст или мал,
    используется встроенный корпус. Seed=None выбирается случайно.
    """
    used_seed = seed if seed is not None else random.randrange(1, 1_000_000)
    parts: List[str] = []
    user_text = (corpus or "").strip()
    if user_text and len(tokenize(user_text)) >= 12:
        parts.append(user_text)
    if include_builtin or not parts:
        parts.append(BUILTIN_CORPUS)
    text = "\n".join(parts)
    model = MarkovModel(order).fit(text)
    result = model.generate(words=words, sentences=sentences, seed=used_seed)
    return result, used_seed


# --------------------------------------------------------------------------- #
#  Lorem ipsum и случайные имена
# --------------------------------------------------------------------------- #
LOREM = (
    "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor "
    "incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud "
    "exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure "
    "dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. "
    "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt "
    "mollit anim id est laborum. Sed ut perspiciatis unde omnis iste natus error sit "
    "voluptatem accusantium doloremque laudantium, totam rem aperiam, eaque ipsa quae ab "
    "illo inventore veritatis et quasi architecto beatae vitae dicta sunt explicabo."
)


def lorem_ipsum(paragraphs: int = 3, sentences_per_para: int = 3, seed: Optional[int] = None) -> str:
    rng = random.Random(seed)
    sents = [s.strip() for s in SENTENCE_SPLIT_RE.split(LOREM) if s.strip()]
    out: List[str] = []
    for _ in range(max(1, min(20, paragraphs))):
        chosen = [rng.choice(sents) for _ in range(max(1, min(10, sentences_per_para)))]
        para = " ".join(chosen)
        out.append(para[0].upper() + para[1:])
    return "\n\n".join(out)


_NAME_ADJ = [
    "Тихий", "Синий", "Глубокий", "Быстрый", "Лунный", "Ясный", "Дикий", "Нежный",
    "Грозный", "Прозрачный", "Северный", "Скрытый", "Вечный", "Ледяной", "Бархатный",
    "Квантовый", "Синтетический", "Медный", "Стеклянный", "Полуночный", "Туманный",
    "Звёздный", "Кибернетический", "Хрустальный", "Мягкий", "Дерзкий", "Полярный",
]
_NAME_NOUN = [
    "Нефрон", "Аксон", "Квант", "Сигнал", "Синус", "Контур", "Пиксель", "Тензор",
    "Вектор", "Атлас", "Фрактал", "Кристалл", "Импульс", "Модуль", "Спектр", "Штрих",
    "Кодекс", "Логос", "Пульс", "Мотив", "Эфир", "Компас", "Фантом", "Осколок",
    "Маяк", "Поток", "Каскад", "Орнамент", "Протон", "Купол", "Вихрь", "Горизонт",
]


def random_names(count: int = 8, seed: Optional[int] = None) -> List[str]:
    rng = random.Random(seed)
    seen = set()
    out: List[str] = []
    guard = 0
    while len(out) < count and guard < count * 30:
        guard += 1
        name = f"{rng.choice(_NAME_ADJ)} {rng.choice(_NAME_NOUN).lower()}"
        if name not in seen:
            seen.add(name)
            out.append(name)
    return out


# --------------------------------------------------------------------------- #
#  Промпт-кузница
# --------------------------------------------------------------------------- #
PROMPT_FIELDS: List[Tuple[str, str]] = [
    ("role", "Роль"),
    ("task", "Задача"),
    ("context", "Контекст"),
    ("constraints", "Ограничения"),
    ("format", "Формат ответа"),
    ("style", "Стиль / тон"),
    ("examples", "Примеры"),
]

PROMPT_SECTIONS: List[Tuple[str, str]] = [
    ("Роль", "role"),
    ("Задача", "task"),
    ("Контекст", "context"),
    ("Ограничения", "constraints"),
    ("Формат ответа", "format"),
    ("Стиль и тон", "style"),
    ("Примеры", "examples"),
]

PROMPT_TEMPLATES: List[Dict[str, object]] = [
    {
        "title": "Универсальный ассистент",
        "hint": "База для любой задачи: роль, задача, рамки и формат.",
        "fields": {
            "role": "Ты — опытный и внимательный ассистент. Отвечаешь точно и по существу.",
            "task": "Помоги решить задачу, описанную ниже.",
            "context": "",
            "constraints": "Не выдумывай факты. Если данных не хватает — задай один уточняющий вопрос.",
            "format": "Структурированный ответ: короткое резюме, затем шаги решения.",
            "style": "Ясно, дружелюбно, без воды.",
            "examples": "",
        },
    },
    {
        "title": "Ревью кода",
        "hint": "Строгое, но полезное код-ревью с приоритетами.",
        "fields": {
            "role": "Ты — Senior-разработчик Python. Проводишь строгое, но доброжелательное код-ревью.",
            "task": "Найди баги, узкие места и предложи улучшения.",
            "context": "```python\n# вставь код сюда\n```",
            "constraints": "Не переписывай весь код без нужды. Указывай проблемные места и объясняй «почему».",
            "format": "Список: критично → желательно → мелочи. В конце — итоговый исправленный фрагмент.",
            "style": "Технический, конкретный, без оценок личности.",
            "examples": "",
        },
    },
    {
        "title": "Объясни просто",
        "hint": "Сложная тема — простыми словами и с аналогией.",
        "fields": {
            "role": "Ты — терпеливый преподаватель, который умеет объяснять сложное простыми словами.",
            "task": "Объясни тему из контекста так, чтобы понял новичок.",
            "context": "Тема: ...",
            "constraints": "Не больше 300 слов. Каждый термин расшифровывай при первом употреблении.",
            "format": "Аналогия из жизни → суть в трёх пунктах → короткий пример → одна типичная ошибка.",
            "style": "Дружелюбный, живой, без снисходительности.",
            "examples": "",
        },
    },
    {
        "title": "Суммаризация текста",
        "hint": "Краткое резюме с главным выводом.",
        "fields": {
            "role": "Ты — редактор, который делает точные выжимки.",
            "task": "Сделай краткое резюме текста из контекста.",
            "context": "...",
            "constraints": "Сохрани факты, имена и цифры. Ничего не добавляй от себя.",
            "format": "3–5 тезисов + один главный вывод.",
            "style": "Нейтральный, информативный.",
            "examples": "",
        },
    },
    {
        "title": "ASCL-художник",
        "hint": "Нейросеть рисует пиксель-арт текстом в формате ASCL.",
        "fields": {
            "role": "Ты — художник ASCL (A Script Capture Language): рисуешь пиксельные картинки текстом. Каждый пиксель записывается явно, а программа собирает из кода PNG.",
            "task": "Нарисуй в формате ASCL: ...",
            "context": "Формат: <type=8px8px>, <form=standart|custom>, <img ...> ... >, <convert format=\"png\">. Строка внутри <img> — строка картинки, ячейки разделяются пробелами. Цвет в standart: R,G,B из 1–2 hex-цифр (1,0,0 = RGB(1,0,0); FF,40,40 = коралл), можно #RRGGBB или FFFFFF. Точка . — прозрачность, 0 — чёрный. В custom — номера из <palette> ... </palette>.",
            "constraints": "Ответ — только один блок ```ascl ... ```. Во всех строках <img> одинаковое число ячеек. Сетка до 48×48, палитра 4–10 цветов.",
            "format": "Один блок ```ascl ... ``` и ничего больше.",
            "style": "Пиксель-арт: чёткий силуэт, тёмный контур, блики сверху-слева.",
            "examples": "```ascl\n<type=8px8px>\n<form=standart>\n<img\n . A0,0,0 A0,0,0 .\n A0,0,0 FF,40,40 FF,40,40\n . FF,40,40 . .\n>\n<convert format=\"png\">\n```",
        },
    },
    {
        "title": "3D-концепт",
        "hint": "Техническое описание модели для процедурной генерации.",
        "fields": {
            "role": "Ты — 3D-модельер и технический художник.",
            "task": "Опиши 3D-модель так, чтобы её можно было собрать из простых примитивов.",
            "context": "Предмет: ...",
            "constraints": "Укажи пропорции, примитивы, симметрию, материалы и палитру из 4–6 цветов.",
            "format": "Концепт-лист: форма → параметры → материалы → 3–5 шагов сборки.",
            "style": "Сжато, по делу, с числами.",
            "examples": "",
        },
    },
    {
        "title": "Промпт для картинки",
        "hint": "Превращает идею в подробный промпт для генератора изображений.",
        "fields": {
            "role": "Ты — промпт-инженер для генераторов изображений.",
            "task": "Составь подробный промпт по идее из контекста.",
            "context": "Идея: ...",
            "constraints": "Один абзац на английском без запрещённых слов. Учти стиль, свет, камеру, композицию и настроение.",
            "format": "Строка «Prompt: ...» на английском, затем «Перевод: ...» на русском.",
            "style": "Насыщенный деталями, образный.",
            "examples": "",
        },
    },
    {
        "title": "Напиши тесты",
        "hint": "Модульные тесты pytest с граничными случаями.",
        "fields": {
            "role": "Ты — инженер по тестированию.",
            "task": "Напиши модульные тесты (pytest) для кода из контекста.",
            "context": "```python\n\n```",
            "constraints": "Покрой обычные случаи, граничные значения и ошибки. Не изменяй тестируемый код.",
            "format": "Один блок ```python ... ``` с тестами.",
            "style": "Кратко, читаемо, с понятными именами тестов.",
            "examples": "",
        },
    },
    {
        "title": "Переводчик-редактор",
        "hint": "Перевод с сохранением смысла и шлифовка стиля.",
        "fields": {
            "role": "Ты — двуязычный редактор (русский и английский).",
            "task": "Переведи текст из контекста и отшлифуй формулировки.",
            "context": "...",
            "constraints": "Сохрани смысл, тон и форматирование. Не добавляй новых фактов.",
            "format": "Сначала перевод, затем 2–3 замечания по стилю.",
            "style": "Естественный язык без кальки.",
            "examples": "",
        },
    },
]


def build_prompt(fields: Dict[str, str]) -> str:
    """Собирает структурированный Markdown-промпт из полей."""
    parts: List[str] = []
    for title, key in PROMPT_SECTIONS:
        val = (fields.get(key) or "").strip()
        if val:
            parts.append(f"## {title}\n{val}")
    return "\n\n".join(parts) + ("\n" if parts else "")


# --------------------------------------------------------------------------- #
#  Статистика и частоты
# --------------------------------------------------------------------------- #
def text_stats(text: str) -> Dict[str, float]:
    """Статистика текста: символы, слова, предложения, время чтения, токены."""
    text = text or ""
    words = re.findall(r"[A-Za-zА-Яа-яЁё0-9]+(?:['’\-][A-Za-zА-Яа-яЁё0-9]+)*", text)
    sentences = [s for s in SENTENCE_SPLIT_RE.split(text.strip()) if s.strip()]
    paragraphs = [p for p in re.split(r"\n\s*\n", text.strip()) if p.strip()]
    lines = text.split("\n") if text else []
    unique = {w.lower() for w in words}
    return {
        "chars": len(text),
        "chars_no_space": len(re.sub(r"\s", "", text)),
        "words": len(words),
        "unique_words": len(unique),
        "sentences": len(sentences),
        "paragraphs": len(paragraphs),
        "lines": len(lines),
        "avg_word_len": (sum(len(w) for w in words) / len(words)) if words else 0.0,
        "reading_min": len(words) / 200.0,
        "tokens_est": int(len(text) / 3.6) if text else 0,
    }


def word_frequency(text: str, top: int = 12, skip_stopwords: bool = True) -> List[Tuple[str, int]]:
    words = [w.lower() for w in re.findall(r"[A-Za-zА-Яа-яЁё]{3,}", text or "")]
    if skip_stopwords:
        words = [w for w in words if w not in STOPWORDS_RU]
    return Counter(words).most_common(top)


def format_stats(st: Dict[str, float]) -> str:
    read = st["reading_min"]
    read_txt = f"{read:.1f} мин" if read >= 1 else f"{max(1, round(read * 60))} сек"
    return (
        f"Символов: {st['chars']}  ·  Слов: {st['words']}  ·  Уникальных: {st['unique_words']}  ·  "
        f"Предложений: {st['sentences']}  ·  Абзацев: {st['paragraphs']}  ·  "
        f"Ср. длина слова: {st['avg_word_len']:.1f}  ·  Чтение: {read_txt}  ·  ~Токенов: {st['tokens_est']}"
    )


# --------------------------------------------------------------------------- #
#  Текст-инструменты
# --------------------------------------------------------------------------- #
ROT13_TABLE = str.maketrans(
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
    "NOPQRSTUVWXYZABCDEFGHIJKLMnopqrstuvwxyzabcdefghijklm",
)


def _split_words(text: str) -> List[str]:
    return re.findall(r"[A-Za-zА-Яа-яЁё0-9]+", text)


def _need_translit():
    from .tools import transliterate  # локальный импорт, чтобы не было цикла
    return transliterate


def transform_text(text: str, op: str) -> str:
    """Применяет текстовую операцию. Неизвестная операция -> ValueError."""
    if op == "upper":
        return text.upper()
    if op == "lower":
        return text.lower()
    if op == "title":
        return re.sub(r"[A-Za-zА-Яа-яЁё]+", lambda m: m.group(0)[:1].upper() + m.group(0)[1:].lower(), text)
    if op == "sentence":
        out = text.lower()
        return re.sub(r"(^|[.!?…]\s+|\n)([a-zа-яё])", lambda m: m.group(1) + m.group(2).upper(), out)
    if op == "snake":
        return "_".join(w.lower() for w in _need_translit()(text).split())
    if op == "kebab":
        return "-".join(w.lower() for w in _need_translit()(text).split())
    if op == "camel":
        words = [w.lower() for w in _need_translit()(text).split()]
        return (words[0] + "".join(w.capitalize() for w in words[1:])) if words else ""
    if op == "pascal":
        return "".join(w.capitalize() for w in _need_translit()(text).split())
    if op == "slug":
        return "-".join(w.lower() for w in _need_translit()(text).split())
    if op == "alternating":
        out = []
        upper = True
        for ch in text:
            if ch.isalpha():
                out.append(ch.upper() if upper else ch.lower())
                upper = not upper
            else:
                out.append(ch)
        return "".join(out)
    if op == "reverse":
        return text[::-1]
    if op == "rot13":
        return text.translate(ROT13_TABLE)
    if op == "sort_lines":
        return "\n".join(sorted(line for line in text.splitlines() if line.strip()))
    if op == "unique_lines":
        seen = set()
        out = []
        for line in text.splitlines():
            key = line.strip()
            if key and key not in seen:
                seen.add(key)
                out.append(line)
        return "\n".join(out)
    if op == "strip_lines":
        return "\n".join(line.strip() for line in text.splitlines())
    if op == "remove_empty_lines":
        return "\n".join(line for line in text.splitlines() if line.strip())
    if op == "trim_spaces":
        out = re.sub(r"[ \t]+", " ", text)
        out = re.sub(r" *\n *", "\n", out)
        out = re.sub(r"\n{3,}", "\n\n", out)
        return out.strip()
    if op == "smart_quotes":
        out = text
        out = re.sub(r'"([^"\n]+)"', r"«\1»", out)
        out = re.sub(r"(?<=\w)'(?=\w)", "’", out)
        return out
    if op == "number_lines":
        return "\n".join(f"{i}. {line}" for i, line in enumerate(text.splitlines(), 1))
    if op == "bullet_lines":
        return "\n".join(f"• {line.strip()}" for line in text.splitlines() if line.strip())
    if op == "strip_punct":
        return re.sub(r"[^\w\s]", "", text, flags=re.UNICODE)
    if op == "ascii_quotes":
        return text.translate(ASCII_SUB)
    raise ValueError(f"неизвестная операция: {op}")


TEXT_OPS: List[Tuple[str, List[Tuple[str, str]]]] = [
    ("Регистр", [("upper", "ВЕРХНИЙ РЕГИСТР"), ("lower", "нижний регистр"),
                ("title", "Каждое Слово"), ("sentence", "Как в предложении"),
                ("alternating", "ЧеРеДоВаНиЕ")]),
    ("Имена и код", [("snake", "snake_case"), ("kebab", "kebab-case"), ("camel", "camelCase"),
                     ("pascal", "PascalCase"), ("slug", "slug / транслит")]),
    ("Строки", [("sort_lines", "Сортировать"), ("unique_lines", "Уникальные"),
                ("strip_lines", "Обрезать пробелы"), ("remove_empty_lines", "Убрать пустые"),
                ("number_lines", "Нумеровать"), ("bullet_lines", "Список •")]),
    ("Чистка и прочее", [("trim_spaces", "Лишние пробелы"), ("smart_quotes", "Умные кавычки"),
                        ("strip_punct", "Убрать пунктуацию"), ("ascii_quotes", "Прямые кавычки"),
                        ("reverse", "Задом наперёд"), ("rot13", "ROT13")]),
]

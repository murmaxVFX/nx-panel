/*
========================================================
 Nx TEXT FORMATTER
 Adobe After Effects / ExtendScript

 Файл должен быть сохранён в UTF-8 (с BOM),
 иначе ExtendScript неверно прочитает кириллицу.
========================================================
*/


/*
========================================================
 JSON ПОЛИФИЛ

 У ExtendScript (движок, на котором выполняется этот
 файл внутри After Effects) НЕТ встроенного объекта
 JSON — ни JSON.parse, ни JSON.stringify. Он нужен
 NxWeatherFill.apply(), куда данные приходят строкой
 JSON из панели (js/index.js). Добавляем по-минимуму,
 только если движок сам его не предоставляет (на всякий
 случай — в новых версиях AE он иногда уже есть).
========================================================
*/

if (
    typeof JSON === "undefined" ||
    JSON === null
) {

    JSON = {

        /*
         * JSON — подмножество синтаксиса выражений JS,
         * поэтому eval с оборачивающими скобками (чтобы
         * "{" не читался как начало блока) — стандартный
         * надёжный способ распарсить его в ExtendScript.
         */

        parse: function (text) {

            return eval("(" + text + ")");

        },


        stringify: function (value) {

            function quote(s) {

                return (
                    '"' +
                    String(s)
                        .replace(/\\/g, "\\\\")
                        .replace(/"/g, '\\"')
                        .replace(/\n/g, "\\n")
                        .replace(/\r/g, "\\r")
                        .replace(/\t/g, "\\t") +
                    '"'
                );

            }

            function enc(v) {

                if (v === null || v === undefined) {

                    return "null";

                }

                var t = typeof v;

                if (t === "number" || t === "boolean") {

                    return String(v);

                }

                if (t === "string") {

                    return quote(v);

                }

                if (v instanceof Array) {

                    var parts = [];
                    var i;

                    for (i = 0; i < v.length; i++) {

                        parts.push(enc(v[i]));

                    }

                    return "[" + parts.join(",") + "]";

                }

                if (t === "object") {

                    var pieces = [];
                    var k;

                    for (k in v) {

                        if (v.hasOwnProperty(k)) {

                            pieces.push(quote(k) + ":" + enc(v[k]));

                        }

                    }

                    return "{" + pieces.join(",") + "}";

                }

                return "null";

            }

            return enc(value);

        }

    };

}


var NxTextFormatter = (function () {


    "use strict";


    /* =====================================================
       КОНСТАНТЫ
    ===================================================== */

    /*
     * Предел TextDocument.fontSize в After Effects.
     */

    var AE_MAX_FONT_SIZE = 1296;


    /*
     * Диапазон трекинга.
     *
     * 0   — обычный текст
     * -10 — максимально допустимое сжатие
     */

    var TRACKING_MAX = 0;

    var TRACKING_MIN = -10;


    /*
     * Шаг перебора размера шрифта.
     */

    var SIZE_STEP = 0.5;


    /* =====================================================
       СЛОВА, КОТОРЫЕ НЕЛЬЗЯ ОСТАВЛЯТЬ В КОНЦЕ СТРОКИ
    ===================================================== */

    /*
     * После этих слов ставится неразрывный пробел,
     * поэтому они всегда уходят на следующую строку
     * вместе со следующим словом.
     */

    var PREPOSITIONS = [

        "в", "во",
        "к", "ко",
        "с", "со",
        "у",
        "о", "об", "обо",
        "от", "ото",
        "до",
        "из", "изо",
        "за",
        "на",
        "по",
        "под", "подо",
        "над", "надо",
        "пред", "предо",
        "перед", "передо",
        "при",
        "про",
        "для",
        "без", "безо",
        "через", "чрез",
        "сквозь",
        "между", "меж",
        "среди", "средь",
        "около",
        "возле",
        "подле",
        "мимо",
        "вдоль",
        "вокруг",
        "против",
        "напротив",
        "после",
        "кроме",
        "ради",
        "сверх",
        "свыше",
        "вне",
        "внутри",
        "внутрь",
        "вместо",
        "вслед",
        "вследствие",
        "ввиду",
        "вроде",
        "наподобие",
        "насчёт", "насчет",
        "поверх",
        "помимо",
        "посреди",
        "посередине",
        "путём", "путем",
        "благодаря",
        "согласно",
        "вопреки",
        "навстречу",
        "несмотря",
        "невзирая",
        "сообразно",
        "соответственно",
        "относительно",
        "касательно",
        "исходя",
        "наряду",
        "включая",

        "из-за",
        "из-под",
        "по-над",
        "по-за"

    ];


    var CONJUNCTIONS = [

        "и",
        "а",
        "но",
        "да",
        "или",
        "либо",
        "ни",
        "то",
        "что",
        "чтобы", "чтоб",
        "как",
        "когда",
        "если",
        "хотя", "хоть",
        "зато",
        "притом",
        "причём", "причем",
        "также",
        "тоже",
        "ибо",
        "пока",
        "покуда",
        "пускай",
        "пусть",
        "словно",
        "будто",
        "точно",
        "чем",
        "нежели",
        "раз",
        "коли",
        "ежели",
        "дабы",
        "однако",
        "значит",
        "потому",
        "поскольку",
        "оттого",
        "затем",
        "тогда",
        "лишь",
        "едва",
        "прежде"

    ];


    /*
     * Частицы, которые нельзя отрывать
     * от ПРЕДЫДУЩЕГО слова.
     *
     * Неразрывный пробел ставится ПЕРЕД ними.
     */

    var PARTICLES_AFTER_WORD = [

        "же", "ж",
        "бы", "б",
        "ли", "ль"

    ];


    /*
     * Частицы, которые нельзя отрывать
     * от СЛЕДУЮЩЕГО слова.
     */

    var PARTICLES_BEFORE_WORD = [

        "не",
        "уж",
        "аж",
        "вот",
        "вон",
        "даже",
        "ведь",
        "разве",
        "неужели",
        "только",
        "именно",
        "почти",
        "всё", "все",
        "ещё", "еще"

    ];


    /* =====================================================
       СОСТОЯНИЕ ОПЕРАЦИИ
    ===================================================== */

    var state = {

        /*
         * Ждём ли мы выбора второго слоя.
         */

        pending: false,


        /*
         * Нормализованный текст, с которым
         * начиналась операция.
         */

        normalizedText: "",


        /*
         * Части текста (предложения).
         */

        parts: [],


        /*
         * "sentence" — разбито по предложениям.
         * "word"     — резервное разбиение по словам
         *              (в тексте не было точки).
         */

        granularity: "sentence",


        /*
         * Композиция.
         */

        compId: -1,


        /*
         * Выбранные блоки по порядку: { index, name }.
         */

        blocks: []

    };


    function resetState() {

        state.pending = false;

        state.normalizedText = "";

        state.parts = [];

        state.granularity = "sentence";

        state.compId = -1;

        state.blocks = [];

    }


    /* =====================================================
       БАЗОВЫЕ УТИЛИТЫ
    ===================================================== */

    function trimText(text) {

        return String(text)
            .replace(/^[\s\u00A0]+/, "")
            .replace(/[\s\u00A0]+$/, "");

    }


    function capitalize(word) {

        return (
            word.charAt(0).toUpperCase() +
            word.substring(1)
        );

    }


    function escapeRegExp(text) {

        return text.replace(
            /([.*+?^${}()|\[\]\\\-])/g,
            "\\$1"
        );

    }


    /* =====================================================
       НЕРАЗРЫВНЫЕ ПРОБЕЛЫ
    ===================================================== */

    /*
     * \b в ExtendScript не работает с кириллицей,
     * поэтому границы слова описываем вручную.
     */

    var LEFT_BOUNDARY =
        "(^|[\\s\\u00A0(\\u00AB\\u201C\"'\\u2014\\u2013])";


    var RIGHT_BOUNDARY =
        "(?=[\\s\\u00A0.,!?;:)\\u00BB\\u201D\"'\\u2014\\u2013]|$)";


    function glueForward(text, word) {

        /*
         * слово + пробел -> слово + NBSP
         */

        var pattern =
            LEFT_BOUNDARY +
            "(" +
            escapeRegExp(word) +
            "|" +
            escapeRegExp(capitalize(word)) +
            ")" +
            "[\\s\\u00A0]+";


        return text.replace(
            new RegExp(pattern, "g"),
            "$1$2\u00A0"
        );

    }


    function glueBackward(text, word) {

        /*
         * пробел + частица -> NBSP + частица
         */

        var pattern =
            "[\\s\\u00A0]+(" +
            escapeRegExp(word) +
            "|" +
            escapeRegExp(capitalize(word)) +
            ")" +
            RIGHT_BOUNDARY;


        return text.replace(
            new RegExp(pattern, "g"),
            "\u00A0$1"
        );

    }


    function applyNonBreakingSpaces(text) {

        var i;


        /*
         * 1. Предлоги.
         */

        for (i = 0; i < PREPOSITIONS.length; i++) {

            text = glueForward(text, PREPOSITIONS[i]);

        }


        /*
         * 2. Союзы.
         */

        for (i = 0; i < CONJUNCTIONS.length; i++) {

            text = glueForward(text, CONJUNCTIONS[i]);

        }


        /*
         * 3. Частицы перед словом.
         */

        for (i = 0; i < PARTICLES_BEFORE_WORD.length; i++) {

            text = glueForward(
                text,
                PARTICLES_BEFORE_WORD[i]
            );

        }


        /*
         * 4. Частицы после слова.
         */

        for (i = 0; i < PARTICLES_AFTER_WORD.length; i++) {

            text = glueBackward(
                text,
                PARTICLES_AFTER_WORD[i]
            );

        }


        /*
         * 5. Любое однобуквенное слово.
         */

        text = text.replace(
            new RegExp(
                LEFT_BOUNDARY +
                "([\\u0410-\\u044F\\u0401\\u0451A-Za-z])" +
                "[\\s\\u00A0]+",
                "g"
            ),
            "$1$2\u00A0"
        );


        /*
         * 6. Тире не должно начинать строку: оно приклеено
         * к предыдущему слову, а перенос возможен только после.
         * Учитываются — – и дефис с пробелами вместо тире.
         */

        text = text.replace(
            /([^\s\u00A0])[\s\u00A0]*([\u2014\u2015])[\s\u00A0]*/g,
            "$1\u00A0$2 "
        );

        text = text.replace(
            /([^\s\u00A0])[\s\u00A0]+(--?|[\u2012\u2013\u2212])(?:[\s\u00A0]+|$)/g,
            "$1\u00A0$2 "
        );

        text = text.replace(
            /([^\s\u00A0])[\s\u00A0]+\u2013(?=[\u0410-\u044F\u0401\u0451A-Za-z])/g,
            "$1\u00A0\u2013 "
        );

        text = trimText(text);


        /*
         * 7. Число и следующее за ним слово.
         */

        text = text.replace(
            /(\d)[\s\u00A0]+/g,
            "$1\u00A0"
        );


        return text;

    }


    /* =====================================================
       НОРМАЛИЗАЦИЯ ТЕКСТА
    ===================================================== */

    function normalizeText(text) {

        text = String(text);


        /*
         * Ручные переносы не нужны:
         * строки ломает сам After Effects
         * по границе текстовой области.
         */

        text = text.replace(/\r\n/g, "\n");

        text = text.replace(/\r/g, "\n");

        text = text.replace(/\n+/g, " ");


        text = text.replace(/[ \t\u00A0]+/g, " ");


        text = trimText(text);


        if (!text) {

            return "";

        }


        return applyNonBreakingSpaces(text);

    }


    /* =====================================================
       РАЗБИЕНИЕ НА ПРЕДЛОЖЕНИЯ
    ===================================================== */

    /*
     * Каждая часть, кроме, возможно, последней,
     * заканчивается знаком конца предложения.
     *
     * Это гарантирует, что первый блок
     * всегда закончится точкой.
     */

    function splitIntoParts(text) {

        var parts = [];


        var regexp =
            /[^.!?\u2026]+[.!?\u2026]+["'\u00BB\u201D)]*(?=[\s\u00A0]|$)/g;


        var match;

        var lastIndex = 0;


        while (
            (match = regexp.exec(text)) !== null
        ) {

            var sentence = trimText(match[0]);


            if (sentence) {

                parts.push(sentence);

            }


            lastIndex = regexp.lastIndex;

        }


        /*
         * Хвост без завершающего знака
         * может находиться только
         * в последнем блоке.
         */

        var tail =
            trimText(text.substring(lastIndex));


        if (tail) {

            parts.push(tail);

        }


        /* тире в начале части уходит в конец предыдущей */

        for (var p = 1; p < parts.length; p++) {

            var dash =
                parts[p].match(/^([\u2012-\u2015\-]+)[\s\u00A0]+/);

            if (dash) {

                parts[p - 1] += "\u00A0" + dash[1];

                parts[p] = parts[p].substring(dash[0].length);

            }

        }


        return parts;

    }


    function joinParts(parts, start, end) {

        if (start >= end) {

            return "";

        }


        return trimText(
            parts.slice(start, end).join(" ")
        );

    }


    /*
     * Резервное разбиение по границе слова.
     *
     * Используется, когда в тексте нет
     * (или всего одна) законченных предложений
     * — например, титр без точки в конце.
     *
     * Разбиваем по обычному пробелу.
     * Пары "предлог/союз + слово" уже склеены
     * неразрывным пробелом (\u00A0) в normalizeText,
     * поэтому такой сплит их не разорвёт.
     */

    function splitIntoWords(text) {

        var raw = text.split(" ");


        var words = [];


        for (var i = 0; i < raw.length; i++) {

            var w = trimText(raw[i]);


            if (w) {

                words.push(w);

            }

        }


        return words;

    }


    /* =====================================================
       СЛОЙ И ТЕКСТОВЫЙ ДОКУМЕНТ
    ===================================================== */

    function getActiveComp() {

        if (!app.project) {

            throw new Error(
                "Проект After Effects не открыт."
            );

        }


        var comp = app.project.activeItem;


        if (
            !comp ||
            !(comp instanceof CompItem)
        ) {

            throw new Error(
                "Откройте композицию After Effects."
            );

        }


        return comp;

    }


    function getSelectedTextLayer(comp) {

        if (comp.selectedLayers.length === 0) {

            throw new Error(
                "Не выбран ни один слой.\n\n" +
                "Выберите текстовый слой."
            );

        }


        if (comp.selectedLayers.length > 1) {

            throw new Error(
                "Выбрано несколько слоёв.\n\n" +
                "Выберите ровно один текстовый слой."
            );

        }


        var layer = comp.selectedLayers[0];


        if (!(layer instanceof TextLayer)) {

            throw new Error(
                "Выбранный слой не является текстовым."
            );

        }


        return layer;

    }


    function getSourceTextProperty(layer) {

        var sourceText =
            layer.property("Source Text");


        if (!sourceText) {

            throw new Error(
                "У слоя \"" +
                layer.name +
                "\" отсутствует Source Text."
            );

        }


        return sourceText;

    }


    function getTextDocument(layer) {

        return getSourceTextProperty(layer).value;

    }


    function isBoxText(layer) {

        return !!getTextDocument(layer).boxText;

    }


    function requireBoxText(layer, label) {

        if (!isBoxText(layer)) {

            throw new Error(
                label +
                " (\"" +
                layer.name +
                "\") — это Point Text.\n\n" +
                "Nx работает только с текстовой областью " +
                "(Paragraph / Box Text).\n\n" +
                "Создайте текст протяжкой рамки " +
                "инструментом Type."
            );

        }

    }


    /* =====================================================
       ПРИМЕНЕНИЕ ТЕКСТА
    ===================================================== */

    function setText(layer, text, fontSize, tracking) {

        var sourceText =
            getSourceTextProperty(layer);


        var doc = sourceText.value;


        /*
         * Меняем только то, что относится к Nx.
         *
         * Шрифт, цвет, выключка, интерлиньяж
         * остаются от самого слоя.
         */

        doc.text = text;

        doc.fontSize = fontSize;

        doc.tracking = tracking;


        sourceText.setValue(doc);

    }


    function restoreDocument(layer, doc) {

        getSourceTextProperty(layer).setValue(doc);

    }


    /* =====================================================
       ПРОВЕРКА ВМЕЩАЕМОСТИ
    ===================================================== */

    function fits(layer, text, fontSize, tracking) {

        setText(layer, text, fontSize, tracking);


        /*
         * Значение нужно перечитать заново:
         * boxOverflow пересчитывается
         * только в новом TextDocument.
         */

        var doc =
            getSourceTextProperty(layer).value;


        if (!doc.boxText) {

            return false;

        }


        return !doc.boxOverflow;

    }


    /* =====================================================
       СЕТКА РАЗМЕРОВ
    ===================================================== */

    /*
     * Размеры от MIN к MAX.
     *
     * Если текст помещается при размере S,
     * он помещается и при любом меньшем,
     * поэтому можно применять бинарный поиск.
     */

    function buildSizeGrid(minSize, maxSize) {

        var sizes = [];


        var value = minSize;


        while (value <= maxSize + 0.0001) {

            sizes.push(
                Math.round(value * 100) / 100
            );


            value += SIZE_STEP;

        }


        if (sizes.length === 0) {

            sizes.push(minSize);

        }


        if (
            sizes[sizes.length - 1] < maxSize - 0.0001
        ) {

            sizes.push(maxSize);

        }


        return sizes;

    }


    /* =====================================================
       ОДИН БЛОК
    ===================================================== */

    /*
     * Максимальный индекс размера,
     * при котором текст помещается.
     *
     * -1 — не помещается даже при MIN.
     */

    function largestFittingSizeIndex(
        layer,
        text,
        tracking,
        sizes
    ) {

        if (
            !fits(layer, text, sizes[0], tracking)
        ) {

            return -1;

        }


        var low = 0;

        var high = sizes.length - 1;

        var best = 0;


        while (low <= high) {

            var mid =
                Math.floor((low + high) / 2);


            if (
                fits(layer, text, sizes[mid], tracking)
            ) {

                best = mid;

                low = mid + 1;

            } else {

                high = mid - 1;

            }

        }


        return best;

    }


    /*
     * Максимально возможный размер.
     *
     * При равном размере предпочитаем
     * трекинг ближе к нулю.
     */

    function findSingleBlockFormat(layer, text, sizes) {

        var best = null;


        for (
            var tracking = TRACKING_MAX;
            tracking >= TRACKING_MIN;
            tracking--
        ) {

            var index =
                largestFittingSizeIndex(
                    layer,
                    text,
                    tracking,
                    sizes
                );


            if (index < 0) {

                continue;

            }


            if (
                best === null ||
                index > best.sizeIndex
            ) {

                best = {

                    sizeIndex: index,

                    fontSize: sizes[index],

                    tracking: tracking

                };

            }


            /*
             * Достигнут максимум сетки.
             */

            if (index === sizes.length - 1) {

                break;

            }

        }


        return best;

    }


    /* =====================================================
       БАЛАНС ДВУХ БЛОКОВ
    ===================================================== */

    function visibleLength(text) {

        return text
            .replace(/[\s\u00A0]+/g, "")
            .length;

    }


    function balanceScore(firstText, secondText) {

        var a = visibleLength(firstText);

        var b = visibleLength(secondText);


        var total = a + b;


        if (total <= 0) {

            return 999999;

        }


        return Math.abs(a - b) / total;

    }


    /* =====================================================
       РАСПРЕДЕЛЕНИЕ ПО ЛЮБОМУ КОЛИЧЕСТВУ БЛОКОВ
    ===================================================== */

    /*
     * Сколько частей подряд (начиная со start)
     * помещается в блок. Возвращает конец отрезка.
     */

    function maxEnd(layer, parts, start, fontSize, tracking) {

        var low = start + 1;
        var high = parts.length;
        var best = start;

        while (low <= high) {

            var mid = Math.floor((low + high) / 2);

            if (fits(layer, joinParts(parts, start, mid), fontSize, tracking)) {

                best = mid;
                low = mid + 1;

            } else {

                high = mid - 1;

            }

        }

        return best;

    }


    /* Сколько частей вмещают все блоки вместе */

    function filledCount(layers, parts, fontSize, tracking) {

        var start = 0;

        for (var i = 0; i < layers.length && start < parts.length; i++) {

            start = maxEnd(layers[i], parts, start, fontSize, tracking);

        }

        return start;

    }


    /*
     * Максимальный размер, при котором весь текст
     * помещается в блоки, и наименьшее сжатие для него.
     */

    function findBlocksFormat(layers, parts, sizes) {

        function allFit(size, tracking) {

            return filledCount(layers, parts, size, tracking) === parts.length;

        }

        var low = 0;
        var high = sizes.length - 1;
        var best = -1;

        while (low <= high) {

            var mid = Math.floor((low + high) / 2);

            if (allFit(sizes[mid], TRACKING_MIN)) {

                best = mid;
                low = mid + 1;

            } else {

                high = mid - 1;

            }

        }

        if (best < 0) {

            return null;

        }

        var tracking = TRACKING_MAX;

        while (tracking > TRACKING_MIN && !allFit(sizes[best], tracking)) {

            tracking--;

        }

        return {
            fontSize: sizes[best],
            tracking: tracking
        };

    }


    /*
     * Делит части между блоками как можно равномернее,
     * не переполняя ни один из них.
     */

    function distributeParts(layers, parts, format) {

        var count = layers.length;
        var size = format.fontSize;
        var tracking = format.tracking;
        var i;

        /* minStart[i] — самое раннее начало блока i, при котором хвост влезет */

        var minStart = [];
        var end = parts.length;

        for (i = count - 1; i >= 0; i--) {

            var low = 0;
            var high = end - 1;
            var first = end;

            while (low <= high) {

                var mid = Math.floor((low + high) / 2);

                if (fits(layers[i], joinParts(parts, mid, end), size, tracking)) {

                    first = mid;
                    high = mid - 1;

                } else {

                    low = mid + 1;

                }

            }

            minStart[i] = first;
            end = first;

        }

        var lengths = [0];

        for (i = 0; i < parts.length; i++) {

            lengths.push(lengths[i] + visibleLength(parts[i]));

        }

        var texts = [];
        var start = 0;

        for (i = 0; i < count - 1; i++) {

            var most = maxEnd(layers[i], parts, start, size, tracking);
            var from = Math.max(start, minStart[i + 1], Math.min(start + 1, most));
            var to = Math.max(from, Math.min(most, parts.length - (count - 1 - i)));
            var goal = lengths[parts.length] * (i + 1) / count;
            var split = from;

            for (var k = from + 1; k <= to; k++) {

                if (Math.abs(lengths[k] - goal) < Math.abs(lengths[split] - goal)) {

                    split = k;

                }

            }

            texts.push(joinParts(parts, start, split));
            start = split;

        }

        texts.push(joinParts(parts, start, parts.length));

        return texts;

    }


    /* =====================================================
       ЗАПОЛНЕНИЕ СТРОК

       Строки заполняются по ширине по максимуму.
    ===================================================== */

    /*
     * Помещается ли фраза в одну строку области.
     * Решает сам After Effects: сравниваем высоту текста
     * в настоящей ширине с высотой заведомо одной строки.
     * Поэтому запас по ширине не нужен.
     */

    function fitsOneLine(layer, comp, text, fontSize, tracking, boxWidth) {

        var sourceText = getSourceTextProperty(layer);

        function heightAt(width) {

            var doc = sourceText.value;

            doc.text = text;
            doc.fontSize = fontSize;
            doc.tracking = tracking;

            /* высота большая, чтобы ничего не обрезалось */
            doc.boxTextSize = [width, 100000];

            sourceText.setValue(doc);

            return layer.sourceRectAtTime(comp.time, false).height;

        }

        var single = heightAt(100000);

        return heightAt(boxWidth) <= single + fontSize * 0.5;

    }


    /*
     * Разбивает текст на токены по обычному пробелу.
     *
     * Неразрывные пробелы (\u00A0) сохраняются внутри
     * токена — такие связки никогда не разрываются.
     */

    function tokenizeForBalance(text) {

        var tokens = text.split(" ");

        var result = [];


        for (var i = 0; i < tokens.length; i++) {

            var token = trimText(tokens[i]);


            if (token) {

                result.push(token);

            }

        }


        return result;

    }


    /*
     * Заполняет каждую строку по максимуму: слова
     * добавляются, пока реальная ширина строки (замер AE)
     * помещается в область. Тире приклеено к предыдущему
     * слову, поэтому остаётся в конце строки.
     *
     * При любой ошибке отдаётся исходный текст, и
     * срабатывает обычный автоперенос AE.
     */

    function buildBalancedText(layer, comp, text, fontSize, tracking) {

        var snapshot = null;

        try {

            snapshot = getTextDocument(layer);

            var tokens = tokenizeForBalance(text);

            if (!snapshot.boxText || tokens.length < 2) {

                return text;

            }

            var boxWidth = snapshot.boxTextSize[0];

            var lines = [];
            var line = tokens[0];

            for (var i = 1; i < tokens.length; i++) {

                var candidate = line + " " + tokens[i];

                if (
                    fitsOneLine(
                        layer, comp, candidate,
                        fontSize, tracking, boxWidth
                    )
                ) {

                    line = candidate;

                } else {

                    lines.push(line);
                    line = tokens[i];

                }

            }

            lines.push(line);

            /* вернуть настоящую ширину области после замеров */

            restoreDocument(layer, snapshot);

            var result = lines.join("\r");

            if (fits(layer, result, fontSize, tracking)) {

                return result;

            }

            restoreDocument(layer, snapshot);

            return text;

        } catch (error) {

            if (snapshot) {

                restoreDocument(layer, snapshot);

            }

            return text;

        }

    }


    /* =====================================================
       ШАГ 1 — ОДИН СЛОЙ
    ===================================================== */

    function firstApply(
        comp,
        layer,
        text,
        minSize,
        maxSize
    ) {

        requireBoxText(
            layer,
            "Выбранный текстовый слой"
        );


        var original = getTextDocument(layer);


        var sizes = buildSizeGrid(minSize, maxSize);


        /*
         * Пытаемся поместить весь текст.
         */

        var single =
            findSingleBlockFormat(layer, text, sizes);


        if (single) {

            var balancedSingle =
                buildBalancedText(
                    layer,
                    comp,
                    text,
                    single.fontSize,
                    single.tracking
                );


            setText(
                layer,
                balancedSingle,
                single.fontSize,
                single.tracking
            );


            resetState();


            return (
                "OK\n\n" +
                "Размер: " + single.fontSize + " px\n" +
                "Трекинг: " + single.tracking
            );

        }


        /*
         * Весь текст не помещается.
         *
         * Возвращаем слой в исходное состояние:
         * пока пользователь не выберет второй слой,
         * мы ничего не меняем.
         */

        restoreDocument(layer, original);


        var parts = splitIntoParts(text);

        var granularity = "sentence";


        /*
         * В тексте нет двух законченных предложений
         * (частый случай для титров без точки).
         *
         * Переходим на резервное разбиение
         * по границе слова.
         */

        if (parts.length < 2) {

            parts = splitIntoWords(text);

            granularity = "word";

        }


        if (parts.length < 2) {

            return (
                "Ошибка.\n\n" +
                "Текст не помещается в выбранную " +
                "текстовую область при размере от " +
                minSize + " до " + maxSize +
                " и трекинге до " + TRACKING_MIN + ".\n\n" +
                "Разделить его на два блока нельзя: " +
                "в тексте только одно слово.\n\n" +
                "Увеличьте текстовую область " +
                "или уменьшите MIN."
            );

        }


        state.pending = true;

        state.normalizedText = text;

        state.parts = parts;

        state.granularity = granularity;

        state.compId = comp.id;

        state.blocks = [{ index: layer.index, name: layer.name }];


        return (
            "Текст не помещается в один блок.\n\n" +
            "Выберите следующий текстовый слой и снова нажмите " +
            "«Применить».\n\n" +
            "Чтобы начать заново, нажмите кнопку сброса."
        );

    }


    /* =====================================================
       СЛЕДУЮЩИЕ БЛОКИ (2, 3, 4 ...)
    ===================================================== */

    function nextApply(comp, newLayer, minSize, maxSize) {

        requireBoxText(newLayer, "Выбранный текстовый слой");

        var layers = [];
        var i;

        for (i = 0; i < state.blocks.length; i++) {

            var block = state.blocks[i];
            var found =
                block.index <= comp.numLayers ? comp.layer(block.index) : null;

            if (
                !found ||
                !(found instanceof TextLayer) ||
                found.name !== block.name
            ) {

                resetState();

                return (
                    "Ошибка.\n\n" +
                    "Блок \"" + block.name + "\" больше не найден " +
                    "или порядок слоёв изменился.\n\n" +
                    "Начните операцию заново."
                );

            }

            requireBoxText(found, "Текстовый слой");

            layers.push(found);

        }

        layers.push(newLayer);

        var originals = [];

        for (i = 0; i < layers.length; i++) {

            originals.push(getTextDocument(layers[i]));

        }

        function restoreAll() {

            for (var r = 0; r < layers.length; r++) {

                restoreDocument(layers[r], originals[r]);

            }

        }

        var sizes = buildSizeGrid(minSize, maxSize);
        var parts = state.parts;
        var granularity = state.granularity;
        var format = null;

        if (parts.length >= layers.length) {

            format = findBlocksFormat(layers, parts, sizes);

        }

        /*
         * По предложениям не вышло: если их меньше, чем блоков,
         * или какое-то не входит ни в один блок — делим по словам.
         */

        if (!format && granularity === "sentence") {

            var needWords = parts.length < layers.length;

            for (var p = 0; p < parts.length && !needWords; p++) {

                var fitsSomewhere = false;

                for (i = 0; i < layers.length && !fitsSomewhere; i++) {

                    fitsSomewhere =
                        fits(layers[i], parts[p], sizes[0], TRACKING_MIN);

                }

                needWords = !fitsSomewhere;

            }

            if (needWords) {

                parts = splitIntoWords(state.normalizedText);
                granularity = "word";
                format = findBlocksFormat(layers, parts, sizes);

            }

        }

        if (!format) {

            var filled =
                filledCount(layers, parts, sizes[0], TRACKING_MIN);

            restoreAll();

            if (layers.length >= parts.length) {

                resetState();

                return (
                    "Ошибка.\n\n" +
                    "Текст не помещается: блоки слишком малы.\n\n" +
                    "Увеличьте области или уменьшите MIN. " +
                    "Операция сброшена."
                );

            }

            state.blocks.push({ index: newLayer.index, name: newLayer.name });

            return (
                "Выбрано блоков: " + layers.length + ". " +
                "Вмещается " + filled + " из " + parts.length +
                (granularity === "sentence" ? " предложений." : " слов.") +
                "\n\nВыберите следующий текстовый слой " +
                "и снова нажмите «Применить»."
            );

        }

        var texts = distributeParts(layers, parts, format);

        restoreAll();

        for (i = 0; i < layers.length; i++) {

            var balanced =
                buildBalancedText(
                    layers[i],
                    comp,
                    texts[i],
                    format.fontSize,
                    format.tracking
                );

            restoreDocument(layers[i], originals[i]);

            setText(layers[i], balanced, format.fontSize, format.tracking);

        }

        var total = layers.length;

        resetState();

        return (
            "OK\n\n" +
            "Блоков: " + total + "\n" +
            "Размер: " + format.fontSize + " px\n" +
            "Трекинг: " + format.tracking
        );

    }


    /* =====================================================
       ГЛАВНАЯ ФУНКЦИЯ
    ===================================================== */

    function applyText(inputText, minSize, maxSize) {

        var undoOpen = false;


        try {

            /* --- проверка размеров --- */

            minSize = parseFloat(minSize);

            maxSize = parseFloat(maxSize);


            if (
                isNaN(minSize) ||
                isNaN(maxSize)
            ) {

                return (
                    "Ошибка.\n\n" +
                    "MIN и MAX должны быть числами."
                );

            }


            if (
                minSize <= 0 ||
                maxSize <= 0
            ) {

                return (
                    "Ошибка.\n\n" +
                    "MIN и MAX должны быть больше 0."
                );

            }


            if (minSize > maxSize) {

                return (
                    "Ошибка.\n\n" +
                    "MIN не может быть больше MAX."
                );

            }


            if (minSize > AE_MAX_FONT_SIZE) {

                return (
                    "Ошибка.\n\n" +
                    "MIN не может быть больше " +
                    AE_MAX_FONT_SIZE + "."
                );

            }


            if (maxSize > AE_MAX_FONT_SIZE) {

                maxSize = AE_MAX_FONT_SIZE;

            }


            /* --- текст --- */

            var text = normalizeText(inputText);


            if (!text) {

                return (
                    "Ошибка.\n\n" +
                    "Введите текст."
                );

            }


            /* --- композиция и слой --- */

            var comp = getActiveComp();

            var layer = getSelectedTextLayer(comp);


            /*
             * Второй шаг возможен, только если:
             *
             * 1. первый шаг был выполнен;
             * 2. текст в поле не менялся;
             * 3. та же композиция;
             * 4. выбран ДРУГОЙ слой.
             *
             * Во всех остальных случаях
             * начинается новая операция.
             */

            var sameOperation =
                state.pending &&
                state.normalizedText === text &&
                comp.id === state.compId;


            if (sameOperation) {

                for (var u = 0; u < state.blocks.length; u++) {

                    if (layer.index === state.blocks[u].index) {

                        return (
                            "Ошибка.\n\n" +
                            "Этот слой уже выбран.\n\n" +
                            "Выберите ДРУГОЙ текстовый слой " +
                            "и нажмите «Применить»."
                        );

                    }

                }

            }


            app.beginUndoGroup("Nx Text Formatter");

            undoOpen = true;


            var result;


            if (sameOperation) {

                result =
                    nextApply(
                        comp,
                        layer,
                        minSize,
                        maxSize
                    );

            } else {

                resetState();


                result =
                    firstApply(
                        comp,
                        layer,
                        text,
                        minSize,
                        maxSize
                    );

            }


            app.endUndoGroup();

            undoOpen = false;


            return result;


        } catch (error) {

            if (undoOpen) {

                try {

                    app.endUndoGroup();

                } catch (ignored) {}

            }


            resetState();


            return (
                "Ошибка Nx.\n\n" +
                (error && error.message
                    ? error.message
                    : String(error))
            );

        }

    }


    /* =====================================================
       СБРОС ИЗ ПАНЕЛИ
    ===================================================== */

    function cancel() {

        resetState();


        return "OK";

    }


    /* =====================================================
       ПУБЛИЧНЫЙ ИНТЕРФЕЙС
    ===================================================== */

    return {

        applyText: applyText,

        cancel: cancel

    };


})();


/*
========================================================
 Nx FREEZE FRAME
 Adobe After Effects / ExtendScript

 Аналог Layer > Time > Freeze Frame:
 включает Time Remap у выбранных слоёв
 и оставляет одно ключевое значение,
 равное текущему кадру, на всю длину слоя.
========================================================
*/


var NxFreezeFrame = (function () {


    "use strict";


    /* =====================================================
       КОМПОЗИЦИЯ
    ===================================================== */

    function getActiveComp() {

        if (!app.project) {

            throw new Error(
                "Проект After Effects не открыт."
            );

        }


        var comp = app.project.activeItem;


        if (
            !comp ||
            !(comp instanceof CompItem)
        ) {

            throw new Error(
                "Откройте композицию After Effects."
            );

        }


        return comp;

    }


    /* =====================================================
       ЗАМОРОЗКА ОДНОГО СЛОЯ
    ===================================================== */

    /*
     * Замораживает слой на кадре под указателем времени
     * и растягивает слой на всю длину композиции.
     *
     * Как это устроено:
     *   1. включаем Time Remap (если ещё не включён);
     *   2. запоминаем, какой кадр источника показывается
     *      под указателем;
     *   3. удаляем ВСЕ ключи Time Remap;
     *   4. ставим ОДИН ключ под указателем с этим значением
     *      (весь слой показывает этот кадр);
     *   5. In слоя = 0, Out слоя = длительность композиции.
     *
     * Возвращает:
     *   "ok"          - слой заморожен;
     *   "unsupported" - у слоя нет Time Remap
     *                   (солид, null, adjustment, текст,
     *                   шейп, камера, свет);
     *   "outside"     - указатель вне слоя (левее In
     *                   или правее последнего кадра):
     *                   под указателем нет кадра.
     */

    function freezeLayer(layer, compTime, halfFrame, compDuration) {

        if (!layer.canSetTimeRemapEnabled) {

            return "unsupported";

        }


        if (
            compTime < layer.inPoint - halfFrame ||
            compTime >= layer.outPoint - halfFrame
        ) {

            return "outside";

        }


        if (!layer.timeRemapEnabled) {

            layer.timeRemapEnabled = true;

        }


        var timeRemap =
            layer.timeRemap;


        /*
         * Кадр источника, который сейчас виден под
         * указателем (с учётом текущих ключей
         * и выражений, если они есть).
         */

        var frozenValue =
            timeRemap.valueAtTime(
                compTime,
                false
            );


        /*
         * Сначала ставим ключ под указателем
         * (если он там уже есть, его значение заменится),
         * и только потом удаляем все остальные.
         * Так у Time Remap ни на одном шаге не бывает
         * 0 ключей. Идём с конца, чтобы индексы
         * не сдвигались.
         */

        timeRemap.setValueAtTime(
            compTime,
            frozenValue
        );


        var k;

        for (
            k = timeRemap.numKeys;
            k >= 1;
            k--
        ) {

            if (
                Math.abs(
                    timeRemap.keyTime(k) - compTime
                ) > halfFrame
            ) {

                timeRemap.removeKey(k);

            }

        }


        /*
         * Растягиваем слой на всю композицию.
         * Time Remap уже включён, поэтому слой можно
         * тянуть за пределы исходного клипа.
         */

        layer.inPoint = 0;

        layer.outPoint = compDuration;


        return "ok";

    }


    /* =====================================================
       ГЛАВНАЯ ФУНКЦИЯ
    ===================================================== */

    function freezeFrame() {

        var undoOpen = false;


        try {

            var comp =
                getActiveComp();


            if (
                comp.selectedLayers.length === 0
            ) {

                throw new Error(
                    "Не выбран ни один слой.\n\n" +
                    "Выберите видео-слой или предкомпозицию."
                );

            }


            var halfFrame =
                comp.frameDuration / 2;

            var compTime =
                comp.time;

            var layers =
                comp.selectedLayers;


            var frozenCount = 0;

            var unsupportedNames = [];

            var outsideNames = [];

            var errors = [];

            var status;

            var i;


            app.beginUndoGroup(
                "Nx Freeze Frame"
            );

            undoOpen = true;


            for (
                i = 0;
                i < layers.length;
                i++
            ) {

                try {

                    status =
                        freezeLayer(
                            layers[i],
                            compTime,
                            halfFrame,
                            comp.duration
                        );

                } catch (layerError) {

                    status = "error";

                    errors.push(
                        "\"" + layers[i].name + "\": " +
                        (layerError && layerError.message
                            ? layerError.message
                            : String(layerError)) +
                        (layerError && layerError.line
                            ? " [строка " + layerError.line + "]"
                            : "")
                    );

                }


                if (status === "ok") {

                    frozenCount++;

                } else if (status === "unsupported") {

                    unsupportedNames.push(layers[i].name);

                } else if (status === "outside") {

                    outsideNames.push(layers[i].name);

                }

            }


            app.endUndoGroup();

            undoOpen = false;


            var details = "";


            if (unsupportedNames.length > 0) {

                details +=
                    "Нет Time Remap (не видео и не " +
                    "предкомпозиция): " +
                    unsupportedNames.join(", ") + "\n";

            }


            if (outsideNames.length > 0) {

                details +=
                    "Указатель времени вне слоя: " +
                    outsideNames.join(", ") + "\n";

            }


            if (errors.length > 0) {

                details += errors.join("\n") + "\n";

            }


            if (frozenCount === 0) {

                return NxCommon.tidy(
                    "Ошибка.\n\n" +
                    "Freeze Frame не применён.\n\n" +
                    details
                );

            }


            /*
             * Всё прошло без пропусков — панель молчит.
             * Если что-то пропущено — покажем причину.
             */

            if (details !== "") {

                return NxCommon.tidy(
                    "Nx: заморожено слоёв: " + frozenCount +
                    ".\n\n" +
                    details
                );

            }


            return "OK";


        } catch (error) {

            if (undoOpen) {

                try {

                    app.endUndoGroup();

                } catch (ignored) {}

            }


            return NxCommon.tidy(
                "Ошибка Nx.\n\n" +
                (error && error.message
                    ? error.message
                    : String(error))
            );

        }

    }


    /* =====================================================
       ПУБЛИЧНЫЙ ИНТЕРФЕЙС
    ===================================================== */

    return {

        freezeFrame: freezeFrame

    };


})();



/*
========================================================
 Nx COMMON
 Общие функции для ADD LAYERS / ALIGN / ANCHOR POINT.

 ExtendScript = ES3: без let/const, стрелочных функций,
 Array.forEach / indexOf / map и т.п.
========================================================
*/


var NxCommon = (function () {


    "use strict";


    var EPS = 0.000001;


    /* =====================================================
       КОМПОЗИЦИЯ
    ===================================================== */

    function getActiveComp() {

        if (!app.project) {

            throw new Error(
                "Проект After Effects не открыт."
            );

        }


        var comp = app.project.activeItem;


        if (
            !comp ||
            !(comp instanceof CompItem)
        ) {

            throw new Error(
                "Откройте композицию After Effects."
            );

        }


        return comp;

    }


    /*
     * Текст ошибки + номер строки в main.jsx
     * (ExtendScript кладёт его в error.line).
     */

    function describe(error) {

        var text = error && error.message
            ? error.message
            : String(error);


        if (error && error.line) {

            text += " [строка " + error.line + "]";

        }


        return text;

    }


    /*
     * Оставляет в тексте только ПЕРВЫЙ пустой абзац
     * (заголовок + тело). Все остальные "\n\n"
     * превращаются в "\n": панель показывает alert
     * и обрезает всё после второго пустого абзаца,
     * из-за чего причина ошибки терялась.
     */

    function tidy(text) {

        text = String(text);

        var first = text.indexOf("\n\n");

        if (first === -1) {

            return text;

        }


        var head = text.substring(0, first);

        var rest = text.substring(first + 2);


        while (rest.indexOf("\n\n") !== -1) {

            rest = rest.replace("\n\n", "\n");

        }


        return head + "\n\n" + rest;

    }


    function errorText(error) {

        return tidy("Ошибка Nx.\n\n" + describe(error));

    }


    /* =====================================================
       МАТРИЦЫ 2D

       Матрица = [a, b, c, d, e, f]

       x' = a*x + c*y + e
       y' = b*x + d*y + f
    ===================================================== */

    /*
     * m * n  (сначала применяется n, потом m)
     */

    function multiply(m, n) {

        return [

            m[0] * n[0] + m[2] * n[1],

            m[1] * n[0] + m[3] * n[1],

            m[0] * n[2] + m[2] * n[3],

            m[1] * n[2] + m[3] * n[3],

            m[0] * n[4] + m[2] * n[5] + m[4],

            m[1] * n[4] + m[3] * n[5] + m[5]

        ];

    }


    /* =====================================================
       ТРАНСФОРМ СЛОЯ
    ===================================================== */

    function transformGroup(layer) {

        return layer.property("ADBE Transform Group");

    }


    /*
     * 3D-слои с Orientation / X Rotation / Y Rotation
     * не поддерживаются: их проекцию в плоскость
     * композиции нельзя описать 2D-матрицей.
     */

    function has3DRotation(layer) {

        if (!layer.threeDLayer) {

            return false;

        }


        var group = transformGroup(layer);

        var names = [
            "ADBE Orientation",
            "ADBE Rotate X",
            "ADBE Rotate Y"
        ];

        var i;
        var j;
        var p;
        var v;


        for (i = 0; i < names.length; i++) {

            p = group.property(names[i]);

            if (!p) {

                continue;

            }


            if (p.numKeys > 0) {

                return true;

            }


            v = p.value;

            if (typeof v === "number") {

                v = [v];

            }


            for (j = 0; j < v.length; j++) {

                if (Math.abs(v[j]) > EPS) {

                    return true;

                }

            }

        }


        return false;

    }


    function getPosition(layer, time) {

        var group = transformGroup(layer);

        var position = group.property("ADBE Position");


        if (position.dimensionsSeparated) {

            return [

                group.property("ADBE Position_0")
                    .valueAtTime(time, false),

                group.property("ADBE Position_1")
                    .valueAtTime(time, false)

            ];

        }


        var v = position.valueAtTime(time, false);

        return [v[0], v[1]];

    }


    /*
     * Матрица слоя: пространство слоя -> пространство
     * композиции, с учётом всей цепочки родителей.
     *
     * M = Parent * T(position) * R * S * T(-anchor)
     */

    function layerMatrix(layer, time) {

        if (has3DRotation(layer)) {

            throw new Error(
                "Слой \"" + layer.name + "\" — 3D с поворотом " +
                "по X/Y или Orientation (не поддерживается)."
            );

        }


        var group = transformGroup(layer);

        var pos = getPosition(layer, time);

        var anchor = group.property("ADBE Anchor Point")
            .valueAtTime(time, false);

        var scale = group.property("ADBE Scale")
            .valueAtTime(time, false);

        var rotation = group.property("ADBE Rotate Z")
            .valueAtTime(time, false) * Math.PI / 180;


        var cos = Math.cos(rotation);

        var sin = Math.sin(rotation);

        var sx = scale[0] / 100;

        var sy = scale[1] / 100;


        var m = [

            cos * sx,

            sin * sx,

            -sin * sy,

            cos * sy,

            0,

            0

        ];


        m[4] = pos[0] - (m[0] * anchor[0] + m[2] * anchor[1]);

        m[5] = pos[1] - (m[1] * anchor[0] + m[3] * anchor[1]);


        if (layer.parent) {

            m = multiply(
                layerMatrix(layer.parent, time),
                m
            );

        }


        return m;

    }


    /*
     * ВАЖНО: в ExtendScript ShapeLayer и TextLayer
     * не проходят проверку на принадлежность к AVLayer,
     * хотя формально наследуют его. Поэтому вместо
     * такой проверки исключаем только камеры и свет.
     */

    function hasBounds(layer) {

        if (
            layer instanceof CameraLayer ||
            layer instanceof LightLayer
        ) {

            return false;

        }


        var m = layer.matchName;

        return (
            m !== "ADBE Camera Layer" &&
            m !== "ADBE Light Layer"
        );

    }


    /* =====================================================
       ГРАНИЦЫ СЛОЯ В КООРДИНАТАХ КОМПОЗИЦИИ

       Возвращает габаритный прямоугольник (AABB)
       с учётом позиции, масштаба, поворота и родителей.
    ===================================================== */

    function getBounds(layer, time, includeExtents) {

        if (!hasBounds(layer)) {

            throw new Error(
                "Слой \"" + layer.name + "\" не имеет границ " +
                "(камера или свет)."
            );

        }


        var rect = layer.sourceRectAtTime(
            time,
            !!includeExtents
        );

        var m = layerMatrix(layer, time);


        var xs = [
            rect.left,
            rect.left + rect.width
        ];

        var ys = [
            rect.top,
            rect.top + rect.height
        ];


        var left = null;
        var right = null;
        var top = null;
        var bottom = null;

        var i;
        var j;
        var x;
        var y;


        for (i = 0; i < 2; i++) {

            for (j = 0; j < 2; j++) {

                x = m[0] * xs[i] + m[2] * ys[j] + m[4];

                y = m[1] * xs[i] + m[3] * ys[j] + m[5];


                if (left === null || x < left) { left = x; }

                if (right === null || x > right) { right = x; }

                if (top === null || y < top) { top = y; }

                if (bottom === null || y > bottom) { bottom = y; }

            }

        }


        return {

            left: left,

            right: right,

            top: top,

            bottom: bottom

        };

    }


    /* =====================================================
       ПЕРЕМЕЩЕНИЕ СЛОЯ
    ===================================================== */

    /*
     * Вектор в пространстве композиции ->
     * вектор в пространстве родителя слоя
     * (именно в нём хранится Position).
     */

    function toParentSpace(layer, vx, vy, time) {

        if (!layer.parent) {

            return [vx, vy];

        }


        var p = layerMatrix(layer.parent, time);

        var det = p[0] * p[3] - p[1] * p[2];


        if (Math.abs(det) < EPS) {

            throw new Error(
                "У родителя слоя \"" + layer.name +
                "\" нулевой масштаб."
            );

        }


        return [

            (p[3] * vx - p[2] * vy) / det,

            (-p[1] * vx + p[0] * vy) / det

        ];

    }


    function addDelta(value, delta) {

        if (typeof value === "number") {

            return value + delta[0];

        }


        var result = [];

        var i;


        for (i = 0; i < value.length; i++) {

            result.push(
                value[i] + (i < delta.length ? delta[i] : 0)
            );

        }


        return result;

    }


    /*
     * shiftAllKeys = true  -> сдвигаем все ключи
     *                         (анимация сохраняет форму)
     * shiftAllKeys = false -> значение меняется только
     *                         в текущем кадре
     *                         (как setValue в интерфейсе AE)
     */

    function shiftProperty(prop, delta, time, shiftAllKeys) {

        var i;


        if (prop.numKeys > 0) {

            if (shiftAllKeys) {

                for (i = 1; i <= prop.numKeys; i++) {

                    prop.setValueAtKey(
                        i,
                        addDelta(prop.keyValue(i), delta)
                    );

                }

            } else {

                prop.setValueAtTime(
                    time,
                    addDelta(
                        prop.valueAtTime(time, false),
                        delta
                    )
                );

            }

            return;

        }


        prop.setValue(addDelta(prop.value, delta));

    }


    /*
     * Сдвиг Position слоя на (dx, dy)
     * в пространстве родителя.
     */

    function offsetPosition(layer, dx, dy, time, shiftAllKeys) {

        var group = transformGroup(layer);

        var position = group.property("ADBE Position");


        if (position.dimensionsSeparated) {

            shiftProperty(
                group.property("ADBE Position_0"),
                [dx],
                time,
                shiftAllKeys
            );

            shiftProperty(
                group.property("ADBE Position_1"),
                [dy],
                time,
                shiftAllKeys
            );

            return;

        }


        shiftProperty(
            position,
            [dx, dy],
            time,
            shiftAllKeys
        );

    }


    /* =====================================================
       ПУБЛИЧНЫЙ ИНТЕРФЕЙС
    ===================================================== */

    return {

        EPS: EPS,

        getActiveComp: getActiveComp,

        errorText: errorText,

        tidy: tidy,

        describe: describe,

        transformGroup: transformGroup,

        has3DRotation: has3DRotation,

        layerMatrix: layerMatrix,

        hasBounds: hasBounds,

        getBounds: getBounds,

        toParentSpace: toParentSpace,

        offsetPosition: offsetPosition

    };


})();



/*
========================================================
 Nx ADD LAYERS
 Adjustment / Text / Solid / Null

 Длина нового слоя:
   - есть выделение -> от самого раннего In
                       до самого позднего Out
                       выделенных слоёв;
   - нет выделения  -> вся длительность композиции.

 Новый слой встаёт над верхним выделенным слоем
 (как в интерфейсе AE) или наверх стека.
========================================================
*/


var NxAddLayers = (function () {


    "use strict";


    /*
     * Настройки
     */

    var SOLID_COLOR = [1, 1, 1];

    var TEXT_PLACEHOLDER = "Text";

    /*
     * true  -> Paragraph (Box) Text.
     *          Nx Text Formatter работает только с ним.
     * false -> обычный Point Text.
     */

    var USE_BOX_TEXT = true;

    var TEXT_BOX_WIDTH_RATIO = 0.8;

    var TEXT_BOX_HEIGHT_RATIO = 0.4;


    /* =====================================================
       ДЛИНА СЛОЯ
    ===================================================== */

    function getSpan(comp, selected) {

        var start = 0;

        var end = comp.duration;

        var i;


        if (selected.length > 0) {

            start = selected[0].inPoint;

            end = selected[0].outPoint;


            for (i = 1; i < selected.length; i++) {

                if (selected[i].inPoint < start) {

                    start = selected[i].inPoint;

                }

                if (selected[i].outPoint > end) {

                    end = selected[i].outPoint;

                }

            }

        }


        if (end <= start) {

            start = 0;

            end = comp.duration;

        }


        return {

            start: start,

            end: end

        };

    }


    function applySpan(layer, span) {

        layer.startTime = span.start;

        layer.inPoint = span.start;

        layer.outPoint = span.end;

    }


    /* =====================================================
       СОЗДАНИЕ СЛОЯ
    ===================================================== */

    function centerLayer(comp, layer) {

        var time = layer.inPoint;

        var b = NxCommon.getBounds(layer, time, true);


        var dx = comp.width / 2 - (b.left + b.right) / 2;

        var dy = comp.height / 2 - (b.top + b.bottom) / 2;


        var d = NxCommon.toParentSpace(layer, dx, dy, time);


        NxCommon.offsetPosition(layer, d[0], d[1], time, true);

    }


    function createLayer(comp, kind) {

        var w = comp.width;

        var h = comp.height;

        var pa = comp.pixelAspect;

        var layer;


        if (kind === "add-adjustment") {

            layer = comp.layers.addSolid(
                SOLID_COLOR,
                "Adjustment Layer",
                w,
                h,
                pa,
                comp.duration
            );

            layer.adjustmentLayer = true;

            return layer;

        }


        if (kind === "add-solid") {

            return comp.layers.addSolid(
                SOLID_COLOR,
                "Solid",
                w,
                h,
                pa,
                comp.duration
            );

        }


        if (kind === "add-null") {

            layer = comp.layers.addNull(comp.duration);

            layer.name = "Null";

            layer.property("ADBE Transform Group")
                .property("ADBE Position")
                .setValue([w / 2, h / 2]);

            return layer;

        }


        if (kind === "add-text") {

            if (USE_BOX_TEXT) {

                layer = comp.layers.addBoxText(
                    [
                        Math.round(w * TEXT_BOX_WIDTH_RATIO),
                        Math.round(h * TEXT_BOX_HEIGHT_RATIO)
                    ],
                    TEXT_PLACEHOLDER
                );

            } else {

                layer = comp.layers.addText(TEXT_PLACEHOLDER);

            }


            centerLayer(comp, layer);

            return layer;

        }


        throw new Error(
            "Неизвестный тип слоя: " + kind
        );

    }


    /* =====================================================
       ГЛАВНАЯ ФУНКЦИЯ
    ===================================================== */

    function add(kind) {

        var undoOpen = false;


        try {

            var comp = NxCommon.getActiveComp();


            /*
             * Копия выделения: comp.selectedLayers
             * после создания слоя может измениться.
             */

            var selected = [];

            var source = comp.selectedLayers;

            var i;


            for (i = 0; i < source.length; i++) {

                selected.push(source[i]);

            }


            var span = getSpan(comp, selected);


            var topSelected = null;


            for (i = 0; i < selected.length; i++) {

                if (
                    topSelected === null ||
                    selected[i].index < topSelected.index
                ) {

                    topSelected = selected[i];

                }

            }


            app.beginUndoGroup("Nx Add Layer");

            undoOpen = true;


            var layer = createLayer(comp, kind);


            applySpan(layer, span);


            if (topSelected) {

                layer.moveBefore(topSelected);

            }


            /*
             * Выделяем только новый слой.
             */

            for (i = 0; i < selected.length; i++) {

                selected[i].selected = false;

            }

            layer.selected = true;


            app.endUndoGroup();

            undoOpen = false;


            return "OK";


        } catch (error) {

            if (undoOpen) {

                try {

                    app.endUndoGroup();

                } catch (ignored) {}

            }


            return NxCommon.errorText(error);

        }

    }


    return {

        add: add

    };


})();



/*
========================================================
 Nx ALIGN
 Выравнивание выделенных слоёв.

 target = "composition" -> по границам композиции
 target = "selection"   -> по общему габариту
                           выделенных слоёв (нужно >= 2)

 Distribute:
   selection   -> крайние слои остаются на местах,
                  остальные раскладываются с равными
                  промежутками (нужно >= 3);
   composition -> первый слой прижимается к левому/верхнему
                  краю композиции, последний — к правому/
                  нижнему, остальные — с равными
                  промежутками (нужно >= 2).
========================================================
*/


var NxAlign = (function () {


    "use strict";


    /* =====================================================
       СБОР СЛОЁВ
    ===================================================== */

    function collectItems(comp, time) {

        var selected = comp.selectedLayers;

        var items = [];

        var skipped = 0;

        var reasons = [];

        var i;

        var layer;


        for (i = 0; i < selected.length; i++) {

            layer = selected[i];


            if (layer.locked) {

                skipped++;

                reasons.push(
                    "\"" + layer.name + "\": слой заблокирован."
                );

                continue;

            }


            try {

                items.push({

                    layer: layer,

                    bounds: NxCommon.getBounds(layer, time, false)

                });

            } catch (error) {

                skipped++;

                reasons.push(NxCommon.describe(error));

            }

        }


        return {

            items: items,

            skipped: skipped,

            reasons: reasons

        };

    }


    function unionBounds(items) {

        var u = {

            left: items[0].bounds.left,

            right: items[0].bounds.right,

            top: items[0].bounds.top,

            bottom: items[0].bounds.bottom

        };

        var i;

        var b;


        for (i = 1; i < items.length; i++) {

            b = items[i].bounds;

            if (b.left < u.left) { u.left = b.left; }

            if (b.right > u.right) { u.right = b.right; }

            if (b.top < u.top) { u.top = b.top; }

            if (b.bottom > u.bottom) { u.bottom = b.bottom; }

        }


        return u;

    }


    /* =====================================================
       РАСЧЁТ СМЕЩЕНИЙ (в пространстве композиции)
    ===================================================== */

    function alignDeltas(items, action, ref) {

        var deltas = [];

        var i;

        var b;

        var dx;

        var dy;


        for (i = 0; i < items.length; i++) {

            b = items[i].bounds;

            dx = 0;

            dy = 0;


            if (action === "align-left") {

                dx = ref.left - b.left;

            } else if (action === "align-horizontal-center") {

                dx = (ref.left + ref.right) / 2 -
                    (b.left + b.right) / 2;

            } else if (action === "align-right") {

                dx = ref.right - b.right;

            } else if (action === "align-top") {

                dy = ref.top - b.top;

            } else if (action === "align-vertical-center") {

                dy = (ref.top + ref.bottom) / 2 -
                    (b.top + b.bottom) / 2;

            } else if (action === "align-bottom") {

                dy = ref.bottom - b.bottom;

            }


            deltas.push([dx, dy]);

        }


        return deltas;

    }


    function distributeDeltas(items, horizontal, target, comp) {

        var lo = horizontal ? "left" : "top";

        var hi = horizontal ? "right" : "bottom";


        var order = [];

        var i;


        for (i = 0; i < items.length; i++) {

            order.push(i);

        }


        order.sort(function (a, b) {

            var ba = items[a].bounds;

            var bb = items[b].bounds;

            return (ba[lo] + ba[hi]) - (bb[lo] + bb[hi]);

        });


        var n = order.length;

        var first = items[order[0]].bounds;

        var last = items[order[n - 1]].bounds;


        var start;

        var end;


        if (target === "composition") {

            start = 0;

            end = horizontal ? comp.width : comp.height;

        } else {

            start = first[lo];

            end = last[hi];

        }


        var total = 0;


        for (i = 0; i < n; i++) {

            total += items[i].bounds[hi] - items[i].bounds[lo];

        }


        var gap = (end - start - total) / (n - 1);

        var cursor = start;

        var deltas = [];

        var k;

        var b;

        var d;


        for (i = 0; i < items.length; i++) {

            deltas.push([0, 0]);

        }


        for (k = 0; k < n; k++) {

            b = items[order[k]].bounds;

            d = cursor - b[lo];


            if (horizontal) {

                deltas[order[k]] = [d, 0];

            } else {

                deltas[order[k]] = [0, d];

            }


            cursor += (b[hi] - b[lo]) + gap;

        }


        return deltas;

    }


    /* =====================================================
       ПРИМЕНЕНИЕ СМЕЩЕНИЙ

       Если выделены и родитель, и его ребёнок —
       ребёнок уже сдвинется вместе с родителем,
       поэтому свой сдвиг ребёнка уменьшается
       на сдвиг родителя.
    ===================================================== */

    function totalShift(layer, wanted, memo) {

        var key = layer.index;


        if (memo[key]) {

            return memo[key];

        }


        var result;


        if (wanted[key]) {

            result = wanted[key];

        } else if (layer.parent) {

            result = totalShift(layer.parent, wanted, memo);

        } else {

            result = [0, 0];

        }


        memo[key] = result;

        return result;

    }


    function applyDeltas(items, deltas, time) {

        var wanted = {};

        var memo = {};

        var moves = [];

        var reasons = [];

        var i;

        var layer;

        var own;

        var parentShift;

        var local;


        for (i = 0; i < items.length; i++) {

            wanted[items[i].layer.index] = deltas[i];

        }


        /*
         * Сначала считаем всё, потом пишем.
         */

        for (i = 0; i < items.length; i++) {

            layer = items[i].layer;


            try {

                parentShift = layer.parent
                    ? totalShift(layer.parent, wanted, memo)
                    : [0, 0];


                own = [
                    deltas[i][0] - parentShift[0],
                    deltas[i][1] - parentShift[1]
                ];


                if (
                    Math.abs(own[0]) < NxCommon.EPS &&
                    Math.abs(own[1]) < NxCommon.EPS
                ) {

                    continue;

                }


                local = NxCommon.toParentSpace(
                    layer,
                    own[0],
                    own[1],
                    time
                );


                moves.push({

                    layer: layer,

                    dx: local[0],

                    dy: local[1]

                });

            } catch (error) {

                reasons.push(NxCommon.describe(error));

            }

        }


        for (i = 0; i < moves.length; i++) {

            try {

                NxCommon.offsetPosition(
                    moves[i].layer,
                    moves[i].dx,
                    moves[i].dy,
                    time,
                    false
                );

            } catch (error2) {

                reasons.push(
                    "\"" + moves[i].layer.name + "\": " +
                    NxCommon.describe(error2)
                );

            }

        }


        return reasons;

    }


    /* =====================================================
       ГЛАВНАЯ ФУНКЦИЯ
    ===================================================== */

    var ACTIONS = {

        "align-left": 1,

        "align-horizontal-center": 1,

        "align-right": 1,

        "align-top": 1,

        "align-vertical-center": 1,

        "align-bottom": 1,

        "distribute-horizontal": 1,

        "distribute-vertical": 1

    };


    function run(action, target) {

        var undoOpen = false;


        try {

            if (!ACTIONS[action]) {

                throw new Error(
                    "Неизвестное действие: " + action
                );

            }


            if (target !== "composition") {

                target = "selection";

            }


            var comp = NxCommon.getActiveComp();

            var time = comp.time;


            if (comp.selectedLayers.length === 0) {

                throw new Error(
                    "Не выбран ни один слой."
                );

            }


            var collected = collectItems(comp, time);

            var items = collected.items;

            var reasons = collected.reasons;

            var isDistribute = action.indexOf("distribute-") === 0;


            if (items.length === 0) {

                throw new Error(
                    "Нет слоёв, которые можно выровнять.\n\n" +
                    reasons.join("\n")
                );

            }


            /*
             * АВТО-РЕЖИМ.
             *
             * Пользователь выбрал «Selection», но слоёв для
             * выравнивания по выделению не хватает:
             *   - Align:      нужно минимум 2 слоя
             *   - Distribute: нужно минимум 3 слоя
             * В этом случае разово используем композицию.
             * Сам выпадающий список не меняется, поэтому при
             * 2+ слоях (3+ для Distribute) «Selection» работает
             * как обычно.
             */

            if (target === "selection") {

                if (isDistribute && items.length < 3) {

                    target = "composition";

                } else if (!isDistribute && items.length < 2) {

                    target = "composition";

                }

            }


            if (target === "composition" && isDistribute && items.length < 2) {

                throw new Error(
                    "Для Distribute нужно минимум 2 слоя."
                );

            }


            var deltas;


            if (isDistribute) {

                deltas = distributeDeltas(
                    items,
                    action === "distribute-horizontal",
                    target,
                    comp
                );

            } else {

                var ref = target === "composition"
                    ? {
                        left: 0,
                        right: comp.width,
                        top: 0,
                        bottom: comp.height
                    }
                    : unionBounds(items);

                deltas = alignDeltas(items, action, ref);

            }


            app.beginUndoGroup("Nx Align");

            undoOpen = true;


            reasons = reasons.concat(
                applyDeltas(items, deltas, time)
            );


            app.endUndoGroup();

            undoOpen = false;


            if (reasons.length > 0) {

                return NxCommon.tidy(
                    "Nx: часть слоёв пропущена (" + reasons.length +
                    ").\n\n" +
                    reasons.join("\n")
                );

            }


            return "OK";


        } catch (error) {

            if (undoOpen) {

                try {

                    app.endUndoGroup();

                } catch (ignored) {}

            }


            return NxCommon.errorText(error);

        }

    }


    return {

        run: run

    };


})();



/*
========================================================
 Nx ANCHOR POINT
 Перемещает Anchor Point выбранных слоёв
 в одну из 9 точек габарита слоя
 (sourceRectAtTime), не сдвигая слой визуально.
========================================================
*/


var NxAnchor = (function () {


    "use strict";


    var POINTS = {

        "anchor-top-left": ["left", "top"],

        "anchor-top-center": ["center", "top"],

        "anchor-top-right": ["right", "top"],

        "anchor-center-left": ["left", "center"],

        "anchor-center": ["center", "center"],

        "anchor-center-right": ["right", "center"],

        "anchor-bottom-left": ["left", "bottom"],

        "anchor-bottom-center": ["center", "bottom"],

        "anchor-bottom-right": ["right", "bottom"]

    };


    function pick(kind, from, size) {

        if (kind === "left" || kind === "top") {

            return from;

        }

        if (kind === "center") {

            return from + size / 2;

        }

        return from + size;

    }


    function moveAnchor(layer, horizontal, vertical, time) {

        if (layer.locked) {

            throw new Error(
                "Слой \"" + layer.name + "\" заблокирован."
            );

        }


        if (!NxCommon.hasBounds(layer)) {

            throw new Error(
                "Слой \"" + layer.name +
                "\" — камера или свет (не поддерживается)."
            );

        }


        if (NxCommon.has3DRotation(layer)) {

            throw new Error(
                "Слой \"" + layer.name + "\" — 3D с поворотом " +
                "по X/Y или Orientation (не поддерживается)."
            );

        }


        var group = NxCommon.transformGroup(layer);

        var anchorProp = group.property("ADBE Anchor Point");


        if (anchorProp.numKeys > 0) {

            throw new Error(
                "У слоя \"" + layer.name +
                "\" анимирован Anchor Point."
            );

        }


        var rect = layer.sourceRectAtTime(time, false);

        var anchor = anchorProp.valueAtTime(time, false);

        var scale = group.property("ADBE Scale")
            .valueAtTime(time, false);

        var rotation = group.property("ADBE Rotate Z")
            .valueAtTime(time, false) * Math.PI / 180;


        var newX = pick(horizontal, rect.left, rect.width);

        var newY = pick(vertical, rect.top, rect.height);


        /*
         * Смещение якоря в пространстве слоя -> смещение
         * Position в пространстве родителя:
         *
         * delta = R * S * (newAnchor - oldAnchor)
         */

        var ax = (newX - anchor[0]) * scale[0] / 100;

        var ay = (newY - anchor[1]) * scale[1] / 100;

        var cos = Math.cos(rotation);

        var sin = Math.sin(rotation);


        var dx = cos * ax - sin * ay;

        var dy = sin * ax + cos * ay;


        var newAnchor = anchor.length > 2
            ? [newX, newY, anchor[2]]
            : [newX, newY];


        anchorProp.setValue(newAnchor);

        NxCommon.offsetPosition(layer, dx, dy, time, true);

    }


    function apply(action) {

        var undoOpen = false;


        try {

            var point = POINTS[action];


            if (!point) {

                throw new Error(
                    "Неизвестная точка Anchor Point: " + action
                );

            }


            var comp = NxCommon.getActiveComp();

            var time = comp.time;

            var selected = comp.selectedLayers;


            if (selected.length === 0) {

                throw new Error(
                    "Не выбран ни один слой."
                );

            }


            var done = 0;

            var reasons = [];

            var i;


            app.beginUndoGroup("Nx Anchor Point");

            undoOpen = true;


            for (i = 0; i < selected.length; i++) {

                try {

                    moveAnchor(
                        selected[i],
                        point[0],
                        point[1],
                        time
                    );

                    done++;

                } catch (layerError) {

                    reasons.push(
                        NxCommon.describe(layerError)
                    );

                }

            }


            app.endUndoGroup();

            undoOpen = false;


            if (reasons.length > 0) {

                return NxCommon.tidy(
                    "Nx: Anchor Point изменён у слоёв: " + done +
                    ", пропущено: " + reasons.length + ".\n\n" +
                    reasons.join("\n")
                );

            }


            return "OK";


        } catch (error) {

            if (undoOpen) {

                try {

                    app.endUndoGroup();

                } catch (ignored) {}

            }


            return NxCommon.errorText(error);

        }

    }


    return {

        apply: apply

    };


})();



/*
========================================================
 Nx CURVES
 Кривые Value Graph / Speed Graph для выделенных ключей.

 Вызывается из панели (вкладка CURVES):

   NxCurves.apply([x1, y1, x2, y2], linear)

 [x1, y1, x2, y2] — кубическая кривая Безье, как
 cubic-bezier() в CSS:

   (x1, y1) — исходящий handle первого ключа,
   (x2, y2) — входящий handle второго ключа.

 Между каждой парой СОСЕДНИХ выделенных ключей
 одного свойства ставится этот ease:

   первый ключ  -> Out ease,
   второй ключ  -> In ease.

 Перевод Безье в ease After Effects
 (dt — время между ключами, D — изменение значения):

   Out influence = x1 * 100
   Out speed     = (y1 / x1) * D / dt

   In influence  = (1 - x2) * 100
   In speed      = ((1 - y2) / (1 - x2)) * D / dt

 Если у свойства выделен ровно ОДИН ключ, кривая
 применяется к отрезку от него к следующему ключу
 (а если он последний — от предыдущего к нему).

 linear = true: вместо ease ставится линейная
 интерполяция.

 ExtendScript = ES3: без let/const, стрелочных функций,
 Array.forEach / indexOf / map и т.п.
========================================================
*/


var NxCurves = (function () {


    "use strict";


    /* =====================================================
       КОНСТАНТЫ
    ===================================================== */

    /*
     * Influence в After Effects: от 0.1% до 100%.
     */

    var MIN_INFLUENCE = 0.1;

    var MAX_INFLUENCE = 100;


    /*
     * Защита от деления на ноль при расчёте speed.
     */

    var MIN_FRACTION = 0.001;


    /*
     * Сколько точек берём, чтобы измерить длину
     * траектории у пространственных свойств (Position).
     */

    var PATH_SAMPLES = 48;


    /* =====================================================
       ВСПОМОГАТЕЛЬНЫЕ
    ===================================================== */

    function clamp(value, min, max) {

        if (value < min) {

            return min;

        }

        if (value > max) {

            return max;

        }

        return value;

    }


    function toInfluence(fraction) {

        return clamp(
            fraction * 100,
            MIN_INFLUENCE,
            MAX_INFLUENCE
        );

    }


    function isArrayLike(value) {

        return (
            value !== null &&
            typeof value === "object" &&
            typeof value.length === "number"
        );

    }


    function numericSort(a, b) {

        return a - b;

    }


    function checkBezier(bezier) {

        if (
            !bezier ||
            typeof bezier.length !== "number" ||
            bezier.length !== 4
        ) {

            throw new Error(
                "Кривая задана неверно: нужно 4 числа."
            );

        }


        var i;

        for (i = 0; i < 4; i++) {

            if (
                typeof bezier[i] !== "number" ||
                isNaN(bezier[i])
            ) {

                throw new Error(
                    "Кривая задана неверно: не число."
                );

            }

        }


        if (
            bezier[0] < 0 || bezier[0] > 1 ||
            bezier[2] < 0 || bezier[2] > 1
        ) {

            throw new Error(
                "Кривая задана неверно: x1 и x2 " +
                "должны быть от 0 до 1."
            );

        }

    }


    /* =====================================================
       СКОРОСТЬ
    ===================================================== */

    function distance(a, b) {

        var sum = 0;

        var i;

        for (i = 0; i < a.length; i++) {

            var d = b[i] - a[i];

            sum += d * d;

        }

        return Math.sqrt(sum);

    }


    /*
     * Длина траектории между двумя ключами
     * (для Position / Anchor Point: speed измеряется
     * вдоль пути, а не по осям).
     */

    function pathLength(prop, timeA, timeB) {

        var previous = prop.valueAtTime(timeA, true);

        var total = 0;

        var i;

        for (i = 1; i <= PATH_SAMPLES; i++) {

            var time =
                timeA +
                (timeB - timeA) * i / PATH_SAMPLES;

            var current = prop.valueAtTime(time, true);

            total += distance(previous, current);

            previous = current;

        }

        return total;

    }


    /*
     * Изменение значения между ключами a и b.
     *
     * size — сколько KeyframeEase хранит AE у этого
     * свойства:
     *   1 у одномерных и пространственных,
     *   N у многомерных (Scale, Color ...).
     */

    function segmentDeltas(prop, a, b, size) {

        var valueA = prop.keyValue(a);

        var valueB = prop.keyValue(b);

        var deltas = [];

        var i;


        if (
            typeof valueA === "number" &&
            typeof valueB === "number"
        ) {

            deltas.push(valueB - valueA);

        } else if (
            isArrayLike(valueA) &&
            isArrayLike(valueB)
        ) {

            if (size === 1) {

                deltas.push(
                    pathLength(
                        prop,
                        prop.keyTime(a),
                        prop.keyTime(b)
                    )
                );

            } else {

                for (i = 0; i < valueA.length; i++) {

                    deltas.push(valueB[i] - valueA[i]);

                }

            }

        } else {

            /*
             * Например Mask Path: скорость не определена,
             * работает только influence.
             */

            deltas.push(0);

        }


        if (deltas.length !== size) {

            throw new Error(
                "не удалось определить размерность свойства."
            );

        }


        return deltas;

    }


    function makeOutEase(bezier, deltas, dt) {

        var influence = toInfluence(bezier[0]);

        var ratio =
            bezier[1] / Math.max(bezier[0], MIN_FRACTION);

        var result = [];

        var i;

        for (i = 0; i < deltas.length; i++) {

            result.push(
                new KeyframeEase(
                    ratio * deltas[i] / dt,
                    influence
                )
            );

        }

        return result;

    }


    function makeInEase(bezier, deltas, dt) {

        var influence = toInfluence(1 - bezier[2]);

        var ratio =
            (1 - bezier[3]) /
            Math.max(1 - bezier[2], MIN_FRACTION);

        var result = [];

        var i;

        for (i = 0; i < deltas.length; i++) {

            result.push(
                new KeyframeEase(
                    ratio * deltas[i] / dt,
                    influence
                )
            );

        }

        return result;

    }


    /* =====================================================
       ОТРЕЗКИ МЕЖДУ КЛЮЧАМИ
    ===================================================== */

    /*
     * keys — индексы выделенных ключей по возрастанию
     * (в AE индексы начинаются с 1).
     * Возвращает пары [a, b] соседних ключей.
     */

    function collectSegments(keys, count) {

        var segments = [];

        var i;


        if (keys.length === 1) {

            if (keys[0] < count) {

                segments.push([keys[0], keys[0] + 1]);

            } else if (keys[0] > 1) {

                segments.push([keys[0] - 1, keys[0]]);

            }

            return segments;

        }


        for (i = 0; i < keys.length - 1; i++) {

            if (keys[i + 1] === keys[i] + 1) {

                segments.push([keys[i], keys[i + 1]]);

            }

        }

        return segments;

    }


    /* =====================================================
       ПРИМЕНЕНИЕ К ОДНОМУ СВОЙСТВУ
    ===================================================== */

    function setEase(prop, index, easeIn, easeOut) {

        try {

            prop.setTemporalEaseAtKey(
                index,
                easeIn,
                easeOut
            );

        } catch (firstError) {

            /*
             * Если ключ ещё не Bezier — делаем его Bezier
             * и повторяем.
             */

            prop.setInterpolationTypeAtKey(
                index,
                KeyframeInterpolationType.BEZIER,
                KeyframeInterpolationType.BEZIER
            );

            prop.setTemporalEaseAtKey(
                index,
                easeIn,
                easeOut
            );

        }

    }


    function applyToProperty(prop, bezier, linear) {

        var BEZIER = KeyframeInterpolationType.BEZIER;

        var LINEAR = KeyframeInterpolationType.LINEAR;

        var i;

        var s;


        if (
            !prop.isInterpolationTypeValid(BEZIER) ||
            !prop.isInterpolationTypeValid(LINEAR)
        ) {

            throw new Error(
                "свойство не поддерживает плавную интерполяцию."
            );

        }


        var selected = prop.selectedKeys;

        var keys = [];

        for (i = 0; i < selected.length; i++) {

            keys.push(selected[i]);

        }

        keys.sort(numericSort);


        var segments = collectSegments(keys, prop.numKeys);

        if (segments.length === 0) {

            if (keys.length === 1) {

                throw new Error(
                    "у свойства только один ключ."
                );

            }

            throw new Error(
                "выделенные ключи не соседние " +
                "(нужны ключи подряд)."
            );

        }


        /*
         * План: что поставить каждому ключу.
         * Сначала считаем всё, и только потом пишем,
         * чтобы ключ, общий для двух отрезков, получил
         * и In, и Out за один раз.
         */

        var plan = {};

        var order = [];

        function slot(index) {

            if (!plan[index]) {

                plan[index] = {};

                order.push(index);

            }

            return plan[index];

        }


        var done = 0;

        for (s = 0; s < segments.length; s++) {

            var a = segments[s][0];

            var b = segments[s][1];

            var dt = prop.keyTime(b) - prop.keyTime(a);

            if (dt <= 0) {

                continue;

            }


            if (linear) {

                slot(a).linearOut = true;

                slot(b).linearIn = true;

            } else {

                var size = prop.keyOutTemporalEase(a).length;

                var deltas = segmentDeltas(prop, a, b, size);

                slot(a).outEase = makeOutEase(bezier, deltas, dt);

                slot(b).inEase = makeInEase(bezier, deltas, dt);

            }

            done++;

        }


        if (done === 0) {

            throw new Error(
                "ключи стоят в одном и том же времени."
            );

        }


        for (i = 0; i < order.length; i++) {

            var index = order[i];

            var item = plan[index];

            var easeIn = prop.keyInTemporalEase(index);

            var easeOut = prop.keyOutTemporalEase(index);

            var typeIn = prop.keyInInterpolationType(index);

            var typeOut = prop.keyOutInterpolationType(index);

            var needEase = false;


            if (item.linearIn) {

                typeIn = LINEAR;

            }

            if (item.linearOut) {

                typeOut = LINEAR;

            }

            if (item.inEase) {

                easeIn = item.inEase;

                typeIn = BEZIER;

                needEase = true;

            }

            if (item.outEase) {

                easeOut = item.outEase;

                typeOut = BEZIER;

                needEase = true;

            }


            if (needEase) {

                /*
                 * Auto Bezier и Continuous заставили бы AE
                 * подгонять In и Out друг под друга.
                 */

                try {

                    prop.setTemporalAutoBezierAtKey(index, false);

                } catch (ignoredAuto) {}

                try {

                    prop.setTemporalContinuousAtKey(index, false);

                } catch (ignoredContinuous) {}


                setEase(prop, index, easeIn, easeOut);

            }


            /*
             * Тип интерполяции сторон, которые мы не меняли
             * (или которые нужно сделать Linear), приводим
             * к нужному значению.
             */

            if (
                prop.keyInInterpolationType(index) !== typeIn ||
                prop.keyOutInterpolationType(index) !== typeOut
            ) {

                prop.setInterpolationTypeAtKey(
                    index,
                    typeIn,
                    typeOut
                );

            }

        }

    }


    /* =====================================================
       ВЫДЕЛЕННЫЕ СВОЙСТВА С ВЫДЕЛЕННЫМИ КЛЮЧАМИ
    ===================================================== */

    function collectProperties(comp) {

        var selected = comp.selectedProperties;

        var result = [];

        var i;

        for (i = 0; i < selected.length; i++) {

            var prop = selected[i];

            if (prop.propertyType !== PropertyType.PROPERTY) {

                continue;

            }

            if (prop.numKeys < 1) {

                continue;

            }

            var keys = prop.selectedKeys;

            if (keys && keys.length > 0) {

                result.push(prop);

            }

        }

        return result;

    }


    /* =====================================================
       ПУБЛИЧНАЯ ФУНКЦИЯ
    ===================================================== */

    function apply(bezier, linear) {

        var undoOpen = false;


        try {

            checkBezier(bezier);


            var comp = NxCommon.getActiveComp();

            var props = collectProperties(comp);


            if (props.length === 0) {

                throw new Error(
                    "Не выбраны ключевые кадры.\n\n" +
                    "Выделите ключи в таймлайне " +
                    "(минимум два подряд на одном свойстве)."
                );

            }


            var done = 0;

            var reasons = [];

            var i;


            app.beginUndoGroup("Nx Curves");

            undoOpen = true;


            for (i = 0; i < props.length; i++) {

                try {

                    applyToProperty(props[i], bezier, linear === true);

                    done++;

                } catch (propError) {

                    reasons.push(
                        props[i].name + ": " +
                        NxCommon.describe(propError)
                    );

                }

            }


            app.endUndoGroup();

            undoOpen = false;


            if (done === 0) {

                return NxCommon.tidy(
                    "Nx: кривая не применена.\n\n" +
                    reasons.join("\n")
                );

            }


            if (reasons.length > 0) {

                return NxCommon.tidy(
                    "Nx: кривая применена к свойствам: " + done +
                    ", пропущено: " + reasons.length + ".\n\n" +
                    reasons.join("\n")
                );

            }


            return "OK";


        } catch (error) {

            if (undoOpen) {

                try {

                    app.endUndoGroup();

                } catch (ignored) {}

            }


            return NxCommon.errorText(error);

        }

    }


    return {

        apply: apply

    };


})();


/*
========================================================
 Nx ICONS
 Добавляет PNG-иконку из папки /icons расширения
 новым слоем (footage) в композицию, отцентрированной
 и отмасштабированной под разумный размер.

 Иконка импортируется в проект как обычный футадж-айтем
 (если этот PNG уже импортирован ранее — переиспользуется
 существующий item, дубликаты не создаются).
========================================================
*/


var NxIcons = (function () {


    "use strict";


    /*
     * Размер иконки — доля от меньшей стороны композиции,
     * чтобы слой был разумного размера в любом разрешении.
     */

    var ICON_SIZE_RATIO = 0.35;


    /* =====================================================
       ПОИСК УЖЕ ИМПОРТИРОВАННОГО ФУТАДЖА
    ===================================================== */

    function findExistingFootage(file) {

        var i;

        for (i = 1; i <= app.project.numItems; i++) {

            var item = app.project.item(i);

            if (
                item instanceof FootageItem &&
                item.mainSource &&
                (item.mainSource instanceof FileSource)
            ) {

                try {

                    if (item.mainSource.file.fsName === file.fsName) {

                        return item;

                    }

                } catch (ignored) {}

            }

        }

        return null;

    }


    function importFootage(pngPath) {

        var file = new File(pngPath);

        if (!file.exists) {

            throw new Error(
                "Файл иконки не найден:\n" + pngPath
            );

        }


        var existing = findExistingFootage(file);

        if (existing) {

            return existing;

        }


        var importOptions = new ImportOptions(file);

        return app.project.importFile(importOptions);

    }


    function baseFileName(pngPath) {

        var name = decodeURI(new File(pngPath).name);

        return name.replace(/\.[Pp][Nn][Gg]$/, "");

    }


    /* =====================================================
       ГЛАВНАЯ ФУНКЦИЯ
    ===================================================== */

    function add(pngPath) {

        var undoOpen = false;

        try {

            var comp = NxCommon.getActiveComp();

            if (!pngPath) {

                throw new Error(
                    "Не передан путь к PNG-иконке."
                );

            }


            app.beginUndoGroup("Nx Add Icon");
            undoOpen = true;


            var footageItem = importFootage(pngPath);

            var layer = comp.layers.add(footageItem);

            layer.name = baseFileName(pngPath);


            var nativeWidth = footageItem.width;
            var nativeHeight = footageItem.height;

            var longestSide =
                Math.max(nativeWidth, nativeHeight);

            var targetSpan =
                Math.min(comp.width, comp.height) *
                ICON_SIZE_RATIO;

            var scalePercent =
                (longestSide > 0)
                    ? (targetSpan / longestSide) * 100
                    : 100;


            /*
             * Центрируем иконку в композиции: якорь —
             * в центр её собственных пиксельных размеров,
             * позиция — в центр композиции.
             */

            var transform =
                layer.property("ADBE Transform Group");

            transform.property("ADBE Anchor Point")
                .setValue([nativeWidth / 2, nativeHeight / 2]);

            transform.property("ADBE Position")
                .setValue([comp.width / 2, comp.height / 2]);

            transform.property("ADBE Scale")
                .setValue([scalePercent, scalePercent]);


            layer.selected = true;


            app.endUndoGroup();
            undoOpen = false;


            return "OK";


        } catch (error) {

            if (undoOpen) {

                try {

                    app.endUndoGroup();

                } catch (ignored) {}

            }


            return NxCommon.errorText(error);

        }

    }


    return {

        add: add

    };


})();


/*
========================================================
 Nx WEATHER FILL
 Заполняет Essential Graphics-композиции погоды данными,
 разобранными из сформированного .docx (JS передаёт их
 сюда уже готовым JSON).

 На слое CONTROLLER — ДВА разных pseudo-эффекта с
 параметром "Menu": "Иконки Погоды " (картинка, 12
 пунктов, часть с вариантами "-Ночь") и "Название
 Погоды" (текстовая подпись, 9 пунктов). Их списки
 пунктов (ICON_DROPDOWN_INDEX / NAME_DROPDOWN_INDEX
 ниже) извлечены ДОСЛОВНО из поля pdnm внутри самого
 .aep (POGODA_Bez_Viduchego_na_10_19.aep) — это не
 предположение по скриншоту, а прямая выгрузка данных
 проекта, так что переставлять их больше не нужно.
 У Европы только "Иконки Погоды " — своего контрола
 "Название Погоды" там нет.

 Имена композиций/слоёв ниже получены разбором того же
 .aep-файла:
 - Шапка:    comp "День Сегодня"
     layer "CONTROLLER" -> effect("Месяц")("Menu")       (январь=1 ... декабрь=12)
     layer "CONTROLLER" -> effect("День Недели")("Menu") (Пн=1 ... Вс=7)
     layer "Дата" — число месяца
 - Регионы:  comp "Плашка <ГОРОД>" (БРЕСТ/ВИТЕБСК/...)
     layer "CONTROLLER" -> effect("Иконки Погоды ")("Menu")
     layer "CONTROLLER" -> effect("Название Погоды")("Menu")
     layer "ВЛАЖНОСТЬ [  ЗНАЧЕНИЕ ]"
     layer "ВЕТЕР [ ЗНАЧЕНИЕ ]"
     layer "ТЕМПЕРАТУРА ДНЁМ"  (у МОГИЛЁВ и МИНСК — "ТЕМПЕРАТУРА ДНЁМ 2")
     layer "ТЕМПЕРАТУРА НОЧЬЮ"
 - Неделя:   comp "Плашка ДЕНЬ 1".."Плашка ДЕНЬ 6"
     layer "CONTROLLER" -> effect("Иконки Погоды ")("Menu")
     layer "CONTROLLER" -> effect("Название Погоды")("Menu")
     layer "CONTROLLER" -> effect("День Недели")("Menu")
     layer "Дата"
     layer "ТЕМПЕРАТУРА ДНЁМ 2"
     layer "ТЕМПЕРАТУРА НОЧЬЮ"
 - Европа:   comp "Moskva"/"Kiev"/"Varshava"/"Vilnus"/
             "Riga"/"Tallin"
     layer "CONTROLLER" -> effect("Иконки Погоды ")("Menu")
     layer "ТЕМПЕРАТУРА"

 ВНИМАНИЕ: названия эффекта/слоёв содержат РОВНО такие
 пробелы, как указаны выше (например, "Иконки Погоды "
 с пробелом на конце, "ВЛАЖНОСТЬ [  ЗНАЧЕНИЕ ]" с ДВУМЯ
 пробелами) — это не опечатка в этом файле, а точная
 копия того, что реально лежит в .aep.
========================================================
*/


var NxWeatherFill = (function () {


    "use strict";


    var ICON_EFFECT_NAME = "Иконки Погоды ";
    var NAME_EFFECT_NAME = "Название Погоды";
    var WEEKDAY_EFFECT_NAME = "День Недели";
    var MONTH_EFFECT_NAME = "Месяц";
    var MENU_PROPERTY_NAME = "Menu";

    /*
     * "День Недели" — выпадающий список Понедельник=1 ...
     * Воскресенье=7; "Месяц" — январь=1 ... декабрь=12
     * (оба списка подтверждены из pdnm в .aep). Номер месяца
     * совпадает с номером пункта, поэтому словаря не нужно.
     */


    var REGION_COMP_SUFFIX = {

        brest: "БРЕСТ",
        vitebsk: "ВИТЕБСК",
        gomel: "ГОМЕЛЬ",
        grodno: "ГРОДНО",
        minsk: "МИНСК",
        mogilev: "МОГИЛЁВ"

    };


    var EUROPE_COMP_NAME = {

        "Москва": "Moskva",
        "Киев": "Kiev",
        "Варшава": "Varshava",
        "Вильнюс": "Vilnus",
        "Рига": "Riga",
        "Таллин": "Tallin"

    };


    /*
     * ПОДТВЕРЖДЕНО напрямую из .aep (поле pdnm внутри
     * каждого pseudo-эффекта на слое CONTROLLER хранит
     * список пунктов своего выпадающего меню текстом) —
     * это НЕ предположение, а дословная выгрузка из файла
     * проекта. У "Иконки Погоды " и "Название Погоды" —
     * ДВА РАЗНЫХ списка с разной длиной и нумерацией,
     * поэтому для каждого — свой словарь ниже.
     */

    /* "Иконки Погоды " — 12 пунктов (с вариантами Ночь) */

    var ICON_DROPDOWN_INDEX = {

        "облачно": 1,
        "облачно-ночь": 2,
        "ясно-ночь": 3,
        "ясно": 4,
        "дождь-ночь": 5,
        "гроза": 6,
        "переменная облачность": 7,
        "дождь": 8,
        "снег": 9,
        "мокрый снег": 10,
        "гроза-дождь": 11,
        "солнце-дождь": 12

    };

    /* "Название Погоды" — 9 пунктов (ровно словарь, которым
       заполняется .docx — см. js/index.js) */

    var NAME_DROPDOWN_INDEX = {

        "облачно": 1,
        "ясно": 2,
        "дождь": 3,
        "гроза": 4,
        "снег": 5,
        "мокрый снег": 6,
        "пасмурно": 7,
        "слабый дождь": 8,
        "переменная облачность": 9

    };

    /*
     * Слова словаря "Название Погоды", которых нет среди
     * пунктов "Иконки Погоды" дословно — ближайший
     * смысловой аналог для иконки.
     */

    var NAME_WORD_TO_ICON_WORD = {

        "пасмурно": "Облачно",
        "слабый дождь": "Солнце-Дождь"

    };


    /* =====================================================
       ПОИСК КОМПОЗИЦИИ ПО ИМЕНИ
    ===================================================== */

    /*
     * Имена в проекте набирали руками: где-то лишний пробел,
     * где-то "Е" вместо "Ё", где-то другой регистр — поэтому
     * сравниваем без учёта регистра, ё/е и повторных пробелов.
     */

    function normalizeName(s) {

        return String(s || "")
            .toLowerCase()
            .replace(/ё/g, "е")
            .replace(/\s+/g, " ")
            .replace(/^\s+|\s+$/g, "");

    }


    function findCompByName(name) {

        var i;
        var item;

        /* сначала точное совпадение */

        for (i = 1; i <= app.project.numItems; i++) {

            item = app.project.item(i);

            if (
                item instanceof CompItem &&
                item.name === name
            ) {

                return item;

            }

        }

        /* затем мягкое */

        var wanted = normalizeName(name);

        for (i = 1; i <= app.project.numItems; i++) {

            item = app.project.item(i);

            if (
                item instanceof CompItem &&
                normalizeName(item.name) === wanted
            ) {

                return item;

            }

        }

        return null;

    }


    /*
     * Слой по одному из имён (кандидаты проверяются по
     * порядку): у Могилёва и Минска слой дневной температуры
     * называется "ТЕМПЕРАТУРА ДНЁМ 2", у остальных областей —
     * без "2".
     */

    function findLayerByNames(comp, names) {

        var k;
        var i;

        for (k = 0; k < names.length; k++) {

            var wanted = normalizeName(names[k]);

            for (i = 1; i <= comp.numLayers; i++) {

                if (normalizeName(comp.layer(i).name) === wanted) {

                    return comp.layer(i);

                }

            }

        }

        return null;

    }


    function findEffectByName(layer, name) {

        var found = null;

        try {

            found = layer.effect(name);

        } catch (e1) {

            found = null;

        }

        if (found) { return found; }

        var wanted = normalizeName(name);
        var parade = null;

        try {

            parade = layer.property("ADBE Effect Parade");

        } catch (e2) {

            parade = null;

        }

        if (parade) {

            var i;

            for (i = 1; i <= parade.numProperties; i++) {

                if (normalizeName(parade.property(i).name) === wanted) {

                    return parade.property(i);

                }

            }

        }

        return null;

    }


    function normalizeWord(word) {

        return (
            (word || "")
                .toLowerCase()
                .replace(/^\s+|\s+$/g, "")
        );

    }


    /*
     * Слова из документов, сформированных старой версией
     * панели ("Облачно осадки" — такого пункта нет ни в одном
     * выпадающем списке): приводим к ближайшему существующему.
     */

    var LEGACY_WORD_ALIASES = {

        "облачно осадки": "Слабый Дождь"

    };


    function canonicalWord(word) {

        var key = normalizeWord(word);

        if (LEGACY_WORD_ALIASES.hasOwnProperty(key)) {

            return LEGACY_WORD_ALIASES[key];

        }

        return word;

    }


    function pickIndex(map, word) {

        return map[normalizeWord(word)] || null;

    }


    /*
     * "Название Погоды" пишется как есть; для "Иконки
     * Погоды" то же самое слово переводится в ближайший
     * пункт ИЗ ЕЁ СОБСТВЕННОГО списка (см.
     * NAME_WORD_TO_ICON_WORD), если дословного совпадения
     * нет.
     */

    function pickIconWord(nameWord) {

        var key = normalizeWord(nameWord);

        if (NAME_WORD_TO_ICON_WORD.hasOwnProperty(key)) {

            return NAME_WORD_TO_ICON_WORD[key];

        }

        return nameWord;

    }


    /*
     * В таблице областей "облачность" и "осадки" — два
     * разных слова, а в выпадающем списке AE — одно поле.
     * Если осадки значимые (не "без существенных осадков")
     * — показываем их, иначе берём состояние облачности.
     */

    function pickRegionDropdownWord(cloud, precip) {

        var p = (precip || "").toLowerCase();

        if (
            p &&
            p.indexOf("без существенных осадков") === -1
        ) {

            return precip;

        }

        return cloud;

    }


    function setEffectMenuIndex(comp, effectName, index, log, label) {

        if (!index) {

            log.push(
                label + ": не удалось определить номер пункта " +
                "для «" + effectName + "» — пропущено"
            );

            return;

        }

        var controller = findLayerByNames(comp, ["CONTROLLER"]);

        if (!controller) {

            log.push(label + ": не найден слой CONTROLLER");

            return;

        }

        var effect = findEffectByName(controller, effectName);

        if (!effect) {

            log.push(
                label + ": не найден эффект «" + effectName + "»"
            );

            return;

        }

        try {

            effect.property(MENU_PROPERTY_NAME).setValue(index);

        } catch (e3) {

            log.push(
                label + ": не удалось записать Menu (" + e3.message + ")"
            );

        }

    }


    /*
     * Пишет погоду сразу в оба контрола на слое CONTROLLER:
     * "Иконки Погоды " (картинка) и, если includeNameEffect,
     * "Название Погоды" (текстовая подпись). У Европы
     * второго контрола нет (только иконка).
     */

    /*
     * Небо по тексту облачности с сайта: "cloudy" (облачно / пасмурно,
     * солнца нет), "partly" (малооблачно, переменная облачность,
     * с прояснениями), "clear" (ясно) или "" (неизвестно).
     */
    function skyFromCloudText(cloud) {

        var t = normalizeWord(cloud);

        if (!t) { return ""; }

        if (
            t.indexOf("мало") !== -1 ||
            t.indexOf("перемен") !== -1 ||
            t.indexOf("прояснен") !== -1
        ) {
            return "partly";
        }

        if (t.indexOf("ясн") !== -1) { return "clear"; }

        if (t.indexOf("облачн") !== -1 || t.indexOf("пасмурн") !== -1) {
            return "cloudy";
        }

        return "";

    }

    function hasRainText(raw) {

        var t = normalizeWord(raw);

        return (
            t.indexOf("дожд") !== -1 ||
            t.indexOf("ливен") !== -1 ||
            t.indexOf("ливн") !== -1
        );

    }

    /*
     * Единое место, где название погоды превращается в слово для
     * иконки. ctx (всё необязательное):
     *   sky       — "cloudy" | "partly" | "clear" (из данных сайта)
     *   cloud     — текст облачности с сайта (если sky не задан)
     *   precipRaw — исходный текст осадков ("Гроза. Ливень.")
     *
     * Правила:
     *  1) «Слабый дождь» при облачном небе (облачно / пасмурно) —
     *     иконка «Дождь», а не «Солнце-Дождь»: солнца нет.
     *  2) «Гроза» вместе с дождём или ливнем в тексте осадков —
     *     иконка «Гроза-Дождь».
     *  Остальное — по обычной таблице (pickIconWord).
     */
    function chooseIconWord(nameWord, ctx) {

        var iconWord = pickIconWord(nameWord);
        var key = normalizeWord(nameWord);
        var sky = (ctx && ctx.sky) || skyFromCloudText(ctx && ctx.cloud);

        if (key === "слабый дождь" && sky === "cloudy") {
            return "Дождь";
        }

        if (key === "гроза" && hasRainText(ctx && ctx.precipRaw)) {
            return "Гроза-Дождь";
        }

        return iconWord;

    }

    function setWeatherSelectors(comp, nameWord, log, label, includeNameEffect, ctx) {

        if (!nameWord) {

            log.push(label + ": нет значения погоды — пропущено");

            return;

        }

        nameWord = canonicalWord(nameWord);

        var nameIndex = pickIndex(NAME_DROPDOWN_INDEX, nameWord);
        var iconWord = chooseIconWord(nameWord, ctx);

        var iconIndex = pickIndex(ICON_DROPDOWN_INDEX, iconWord);

        setEffectMenuIndex(comp, ICON_EFFECT_NAME, iconIndex, log, label);

        if (includeNameEffect) {

            setEffectMenuIndex(comp, NAME_EFFECT_NAME, nameIndex, log, label);

        }

    }


    function setLayerText(comp, layerNames, text, log, label) {

        if (
            text === undefined ||
            text === null ||
            text === "" ||
            text === "\u2014"
        ) {

            return;

        }

        var names = (layerNames instanceof Array) ? layerNames : [layerNames];
        var layerName = names.join(" / ");

        var layer = findLayerByNames(comp, names);

        if (!layer) {

            log.push(
                label + ": не найден слой «" + layerName + "»"
            );

            return;

        }

        try {

            var textProp = layer.property("Source Text");
            var textDocument = textProp.value;

            textDocument.text = String(text);

            textProp.setValue(textDocument);

        } catch (e2) {

            log.push(
                label + ": не удалось записать текст в «" +
                layerName + "» (" + e2.message + ")"
            );

        }

    }


    /* =====================================================
       ОБЛАСТИ
    ===================================================== */

    function applyRegion(key, data, log) {

        var suffix = REGION_COMP_SUFFIX[key];
        var label = "Регион " + key;

        if (!suffix) {

            log.push(label + ": неизвестный ключ региона");

            return;

        }

        var compName = "Плашка " + suffix;
        var comp = findCompByName(compName);

        if (!comp) {

            log.push(label + ": не найдена композиция «" + compName + "»");

            return;

        }

        label = compName;

        var dropdownWord = pickRegionDropdownWord(data.cloud, data.precip);

        setWeatherSelectors(
            comp, dropdownWord, log, label, true,
            { cloud: data.cloud, precipRaw: data.precipRaw }
        );

        /* знак % после числа; если он уже есть — не дублируем */
        var humidity =
            String(data.humidity === null || data.humidity === undefined ? "" : data.humidity)
                .replace(/(\d)\s*%?\s*$/, "$1%");

        setLayerText(comp, "ВЛАЖНОСТЬ [  ЗНАЧЕНИЕ ]", humidity, log, label);
        setLayerText(comp, "ВЕТЕР [ ЗНАЧЕНИЕ ]", data.wind, log, label);
        setLayerText(
            comp,
            ["ТЕМПЕРАТУРА ДНЁМ", "ТЕМПЕРАТУРА ДНЁМ 2"],
            data.tempDay, log, label
        );

        setLayerText(
            comp,
            ["ТЕМПЕРАТУРА НОЧЬЮ", "ТЕМПЕРАТУРА НОЧЬЮ 2"],
            data.tempNight, log, label
        );

        log.push(compName + ": заполнено");

    }


    /* =====================================================
       НЕДЕЛЯ ПО МИНСКУ
    ===================================================== */

    /*
     * minsk — данные Минска из областей; передаются только для
     * первого дня недели, у которого погода взята оттуда же.
     */
    function applyWeekDay(index, data, log, minsk) {

        var compName = "Плашка ДЕНЬ " + (index + 1);
        var comp = findCompByName(compName);

        if (!comp) {

            log.push(compName + ": не найдена композиция");

            return;

        }

        var ctx = { sky: data.sky, precipRaw: data.precipRaw };

        if (
            minsk &&
            normalizeWord(pickRegionDropdownWord(minsk.cloud, minsk.precip)) ===
                normalizeWord(data.cloudPrecip)
        ) {
            ctx.cloud = minsk.cloud;
            ctx.precipRaw = ctx.precipRaw || minsk.precipRaw;
        }

        setWeatherSelectors(comp, data.cloudPrecip, log, compName, true, ctx);

        /* день недели (Пн=1 ... Вс=7) — отдельный контрол плашки */

        if (data.weekday) {

            setEffectMenuIndex(
                comp, WEEKDAY_EFFECT_NAME, data.weekday, log, compName
            );

        }

        setLayerText(comp, "Дата", data.dateLabel, log, compName);
        setLayerText(comp, "ТЕМПЕРАТУРА ДНЁМ 2", data.tempDay, log, compName);
        setLayerText(comp, "ТЕМПЕРАТУРА НОЧЬЮ", data.tempNight, log, compName);

        log.push(compName + ": заполнено");

    }


    /* =====================================================
       ШАПКА "День Сегодня": месяц / день недели / число
       (CONTROLLER: "Месяц", "День Недели" + текстовый слой
       "Дата" — в нём только число, месяц и день недели
       выбираются выпадающими списками)
    ===================================================== */

    function applyHeader(header, log) {

        var compName = "День Сегодня";
        var comp = findCompByName(compName);

        if (!comp) {

            log.push(compName + ": не найдена композиция");

            return;

        }

        setEffectMenuIndex(comp, MONTH_EFFECT_NAME, header.month, log, compName);
        setEffectMenuIndex(comp, WEEKDAY_EFFECT_NAME, header.weekday, log, compName);

        setLayerText(comp, "Дата", String(header.day), log, compName);

        log.push(compName + ": заполнено");

    }


    /* =====================================================
       ПОГОДА ЕВРОПЫ
    ===================================================== */

    function applyEurope(ruName, data, log) {

        var compName = EUROPE_COMP_NAME[ruName];

        if (!compName) {

            log.push(
                "Европа «" + ruName + "»: неизвестный город " +
                "(нет в EUROPE_COMP_NAME)"
            );

            return;

        }

        var comp = findCompByName(compName);

        if (!comp) {

            log.push(compName + ": не найдена композиция");

            return;

        }

        setWeatherSelectors(
            comp, data.cloudPrecip, log, compName, false,
            { sky: data.sky }
        );

        setLayerText(comp, "ТЕМПЕРАТУРА", data.tempDay, log, compName);

        log.push(compName + ": заполнено");

    }


    /* =====================================================
       ГЛАВНАЯ ФУНКЦИЯ
    ===================================================== */

    function apply(dataJson) {

        var undoOpen = false;

        try {

            var data = JSON.parse(dataJson);

            app.beginUndoGroup("Nx Fill Weather");
            undoOpen = true;

            var log = [];
            var key;

            if (data.header) {

                applyHeader(data.header, log);

            } else {

                log.push(
                    "Шапка: в документе не найдено «Погода на <число> " +
                    "<месяц> <день недели>» — «День Сегодня» не заполнена"
                );

            }

            for (key in data.regions) {

                if (data.regions.hasOwnProperty(key)) {

                    applyRegion(key, data.regions[key], log);

                }

            }

            var i;

            for (i = 0; i < data.week.length; i++) {

                applyWeekDay(
                    i, data.week[i], log,
                    i === 0 && data.regions ? data.regions.minsk : null
                );

            }

            var city;

            for (city in data.europe) {

                if (data.europe.hasOwnProperty(city)) {

                    applyEurope(city, data.europe[city], log);

                }

            }

            app.endUndoGroup();
            undoOpen = false;

            return "OK\n\n" + log.join("\n");

        } catch (error) {

            if (undoOpen) {

                try {

                    app.endUndoGroup();

                } catch (ignored) {}

            }

            return NxCommon.errorText(error);

        }

    }


    return {

        apply: apply

    };


})();

(function () {

    "use strict";


    /*
    ========================================================
    Nx PANEL
    CEP -> After Effects
    ========================================================
    */


    /* =====================================================
       TABS
    ===================================================== */

    var tabs =
        document.querySelectorAll(".tab");


    var tabContents =
        document.querySelectorAll(".tab-content");


    function switchTab(tabId) {

        for (
            var i = 0;
            i < tabs.length;
            i++
        ) {

            tabs[i].classList.remove("active");

        }


        for (
            var j = 0;
            j < tabContents.length;
            j++
        ) {

            tabContents[j].classList.remove("active");

        }


        var selectedTab =
            document.querySelector(
                '.tab[data-tab="' +
                tabId +
                '"]'
            );


        var selectedContent =
            document.getElementById(
                tabId
            );


        if (selectedTab) {

            selectedTab.classList.add(
                "active"
            );

        }


        if (selectedContent) {

            selectedContent.classList.add(
                "active"
            );

        }

    }


    for (
        var t = 0;
        t < tabs.length;
        t++
    ) {

        tabs[t].addEventListener(
            "click",
            function () {

                var tabId =
                    this.getAttribute(
                        "data-tab"
                    );


                switchTab(tabId);

            }
        );

    }


    /* =====================================================
       DOM
    ===================================================== */

    var textInput =
        document.getElementById(
            "textInput"
        );


    var minFontSize =
        document.getElementById(
            "minFontSize"
        );


    var maxFontSize =
        document.getElementById(
            "maxFontSize"
        );


    var actionButton =
        document.getElementById(
            "actionButton"
        );


    /*
     * При каждом запуске панели поле текста пустое
     * (текст нигде не сохраняется).
     */

    if (textInput) {

        textInput.value = "";

    }


    var freezeFrameButton =
        document.getElementById(
            "freezeFrameButton"
        );


    /* =====================================================
       НАСТРОЙКИ (сохраняются между запусками After Effects)
    ===================================================== */

    /*
     * Что запоминается:
     *   iconsPath  — папка с иконками (любое место на диске)
     *   minFont    — MIN шрифта на вкладке MAIN
     *   maxFont    — MAX шрифта на вкладке MAIN
     *   alignTarget — Selection / Composition в панели Align
     *
     * Хранение двойное:
     *   1) JSON-файл в папке пользовательских данных CEP
     *      (переживает переустановку/обновление расширения);
     *   2) localStorage — запасной вариант.
     */

    var SETTINGS_KEY = "nx.panel.settings.v1";

    var settings = {

        iconsPath: "",

        minFont: null,

        maxFont: null,

        alignTarget: null

    };


    var settingsFs = null;

    try {

        settingsFs = require("fs");

    } catch (settingsNodeError) {

        settingsFs = null;

    }


    function normalizeCepPath(rawPath) {

        var result = decodeURI(rawPath);

        if (result.indexOf("file:///") === 0) {

            var isWin = /^file:\/\/\/[a-zA-Z]:/.test(result);

            result = isWin
                ? result.replace("file:///", "")
                : result.replace("file://", "");

        }

        return result.replace(/\\/g, "/").replace(/\/+$/, "");

    }


    function getSettingsFilePath() {

        if (!window.__adobe_cep__) {

            return null;

        }

        try {

            var userData = normalizeCepPath(
                window.__adobe_cep__.getSystemPath("userData")
            );

            return {

                folder: userData + "/Nx",

                file: userData + "/Nx/settings.json"

            };

        } catch (pathError) {

            return null;

        }

    }


    function loadSettings() {

        var raw = null;

        var location = getSettingsFilePath();

        if (settingsFs && location) {

            try {

                if (settingsFs.existsSync(location.file)) {

                    raw = settingsFs.readFileSync(
                        location.file,
                        "utf8"
                    );

                }

            } catch (readError) {

                raw = null;

            }

        }

        if (!raw) {

            try {

                raw = window.localStorage.getItem(SETTINGS_KEY);

            } catch (storageError) {

                raw = null;

            }

        }

        if (!raw) {

            return;

        }

        try {

            var parsed = JSON.parse(raw);

            if (parsed && typeof parsed === "object") {

                for (var key in settings) {

                    if (
                        Object.prototype.hasOwnProperty.call(settings, key) &&
                        Object.prototype.hasOwnProperty.call(parsed, key)
                    ) {

                        settings[key] = parsed[key];

                    }

                }

            }

        } catch (parseError) {

            /* повреждённый файл — работаем с настройками по умолчанию */

        }

    }


    function saveSettings() {

        var json = JSON.stringify(settings, null, 2);

        var location = getSettingsFilePath();

        if (settingsFs && location) {

            try {

                if (!settingsFs.existsSync(location.folder)) {

                    settingsFs.mkdirSync(
                        location.folder,
                        { recursive: true }
                    );

                }

                settingsFs.writeFileSync(
                    location.file,
                    json,
                    "utf8"
                );

            } catch (writeError) {

                /* пойдём в localStorage */

            }

        }

        try {

            window.localStorage.setItem(SETTINGS_KEY, json);

        } catch (storageError2) {

            /* ничего страшного */

        }

    }


    loadSettings();


    /*
     * Значения MIN / MAX подставляем сразу,
     * пока пользователь ничего не успел нажать.
     */

    if (
        minFontSize &&
        settings.minFont !== null &&
        !isNaN(parseFloat(settings.minFont))
    ) {

        minFontSize.value = settings.minFont;

    }

    if (
        maxFontSize &&
        settings.maxFont !== null &&
        !isNaN(parseFloat(settings.maxFont))
    ) {

        maxFontSize.value = settings.maxFont;

    }


    function rememberFontSizes() {

        settings.minFont = minFontSize.value;

        settings.maxFont = maxFontSize.value;

        saveSettings();

    }


    if (minFontSize) {

        minFontSize.addEventListener("input", rememberFontSizes);

        minFontSize.addEventListener("change", rememberFontSizes);

    }

    if (maxFontSize) {

        maxFontSize.addEventListener("input", rememberFontSizes);

        maxFontSize.addEventListener("change", rememberFontSizes);

    }


    /* =====================================================
       CEP BRIDGE
    ===================================================== */

    /*
     * Мы не используем CSInterface.js.
     *
     * CEP предоставляет __adobe_cep__ напрямую.
     */

    function evalScript(
        script,
        callback
    ) {

        if (
            !window.__adobe_cep__
        ) {

            callback(
                "Ошибка: CEP API After Effects недоступен."
            );

            return;

        }


        window.__adobe_cep__.evalScript(
            script,
            callback
        );

    }


    /* =====================================================
       ПУТЬ К ПАПКЕ РАСШИРЕНИЯ
    ===================================================== */

    /*
     * Общая для loadJSX() и вкладки ICONS функция:
     * возвращает абсолютный путь к папке расширения
     * (без завершающего слэша, со слэшами "/" на любой ОС),
     * либо null, если CEP API недоступен.
     */

    function getExtensionPath() {

        if (
            !window.__adobe_cep__
        ) {

            return null;

        }


        var extensionPath =
            decodeURI(
                window.__adobe_cep__.getSystemPath(
                    "extension"
                )
            );


        /*
         * CEP может вернуть путь в виде
         * file:///C:/... или file:///Users/...
         */

        if (
            extensionPath.indexOf(
                "file:///"
            ) === 0
        ) {

            var isWindows =
                /^file:\/\/\/[a-zA-Z]:/.test(
                    extensionPath
                );


            extensionPath =
                isWindows
                    ? extensionPath.replace(
                        "file:///",
                        ""
                    )
                    : extensionPath.replace(
                        "file://",
                        ""
                    );

        }


        extensionPath =
            extensionPath.replace(
                /\\/g,
                "/"
            );


        extensionPath =
            extensionPath.replace(
                /\/+$/,
                ""
            );


        return extensionPath;

    }


    /* =====================================================
       LOAD MAIN.JSX
    ===================================================== */

    var jsxLoaded =
        false;


    function loadJSX() {

        if (
            !window.__adobe_cep__
        ) {

            return;

        }


        var extensionPath =
            getExtensionPath();


        if (
            !extensionPath
        ) {

            return;

        }


        var jsxPath =
            extensionPath +
            "/jsx/main.jsx";


        /*
         * Экранируем кавычки.
         */

        jsxPath =
            jsxPath.replace(
                /"/g,
                '\\"'
            );


        var script =
            '$.evalFile("' +
            jsxPath +
            '");';


        evalScript(
            script,
            function (result) {

                jsxLoaded =
                    true;

                if (
                    actionButton
                ) {

                    actionButton.disabled =
                        false;

                }


                if (
                    freezeFrameButton
                ) {

                    freezeFrameButton.disabled =
                        false;

                }

            }
        );

    }


    /* =====================================================
       BUTTON INITIAL STATE
    ===================================================== */

    if (actionButton) {

        actionButton.disabled =
            true;

    }


    if (freezeFrameButton) {

        freezeFrameButton.disabled =
            true;

    }


    /* =====================================================
       GET FONT VALUES
    ===================================================== */

    function getFontValues() {

        var min =
            parseFloat(
                minFontSize.value
            );


        var max =
            parseFloat(
                maxFontSize.value
            );


        if (
            isNaN(min) ||
            isNaN(max)
        ) {

            throw new Error(
                "MIN и MAX должны быть числами."
            );

        }


        if (
            min <= 0 ||
            max <= 0
        ) {

            throw new Error(
                "MIN и MAX должны быть больше 0."
            );

        }


        if (
            min > max
        ) {

            throw new Error(
                "MIN не может быть больше MAX."
            );

        }


        /*
         * After Effects TextDocument.fontSize
         * имеет верхний предел 1296.
         */

        if (
            max > 1296
        ) {

            max = 1296;

        }


        if (
            min > 1296
        ) {

            throw new Error(
                "MIN не может быть больше 1296."
            );

        }


        return {

            min: min,

            max: max

        };

    }


    /* =====================================================
       APPLY
    ===================================================== */

    if (actionButton) {

        actionButton.addEventListener(
            "click",
            function () {


                if (!jsxLoaded) {

                    alert(
                        "Скрипт Nx ещё загружается.\n\n" +
                        "Подождите секунду и нажмите «Применить» ещё раз."
                    );

                    return;

                }


                var text =
                    textInput.value;


                if (
                    !text ||
                    !text.trim()
                ) {

                    alert(
                        "Введите текст."
                    );

                    return;

                }


                var fontValues;


                try {

                    fontValues =
                        getFontValues();

                } catch (error) {

                    alert(
                        error.message
                    );

                    return;

                }


                /*
                 * JSON.stringify безопасно
                 * превращает текст в JavaScript-строку.

                 * Например кавычки,
                 * переносы строк и т.д.
                 */

                var safeText =
                    JSON.stringify(
                        text
                    );


                var script =
                    "NxTextFormatter.applyText(" +
                    safeText +
                    "," +
                    fontValues.min +
                    "," +
                    fontValues.max +
                    ");";


                actionButton.disabled =
                    true;


                evalScript(
                    script,
                    function (result) {

                        actionButton.disabled =
                            false;


                        if (!result) {

                            alert(
                                "After Effects не вернул результат."
                            );

                            return;

                        }


                        /*
                         * OK может быть:
                         *
                         * "OK"
                         *
                         * или
                         *
                         * "OK\n\n..."
                         *
                         */

                        if (
                            result.indexOf(
                                "OK"
                            ) === 0
                        ) {

                            /*
                             * Успешное выполнение
                             * не показываем пользователю.
                             *
                             * Поле ввода очищаем, чтобы сразу
                             * вводить следующий текст.
                             */

                            textInput.value = "";

                            textInput.focus();

                            return;

                        }


                        alert(
                            result
                        );

                    }
                );

            }
        );

    }


    /* =====================================================
       СБРОС РАБОТЫ С ТЕКСТОМ
    ===================================================== */

    var textResetButton =
        document.getElementById("textResetButton");


    if (textResetButton) {

        textResetButton.addEventListener(
            "click",
            function () {

                /* текст в поле остаётся — его можно поправить */

                callJSX(
                    "NxTextFormatter.cancel();",
                    function () {

                        flashApplied(textResetButton);

                        textInput.focus();

                    }
                );

            }
        );

    }


    /* =====================================================
       FREEZE FRAME
    ===================================================== */

    if (freezeFrameButton) {

        freezeFrameButton.addEventListener(
            "click",
            function () {


                if (!jsxLoaded) {

                    alert(
                        "Скрипт Nx ещё загружается.\n\n" +
                        "Подождите секунду и нажмите «Freeze Frame» ещё раз."
                    );

                    return;

                }


                freezeFrameButton.disabled =
                    true;


                evalScript(
                    "NxFreezeFrame.freezeFrame();",
                    function (result) {

                        freezeFrameButton.disabled =
                            false;


                        if (!result) {

                            alert(
                                "After Effects не вернул результат."
                            );

                            return;

                        }


                        if (
                            result.indexOf(
                                "OK"
                            ) === 0
                        ) {

                            /*
                             * Успешное выполнение
                             * не показываем пользователю.
                             */

                            return;

                        }


                        alert(
                            result
                        );

                    }
                );

            }
        );

    }


    /* =====================================================
       ОБЩИЙ ВЫЗОВ JSX
       (ADD LAYERS / ALIGN / ANCHOR POINT)
    ===================================================== */

    /*
     * Выполняет скрипт в After Effects.
     *
     * Результат "OK..." — успех, панель молчит.
     * Любой другой текст показывается пользователю.
     *
     * onSuccess вызывается только при успехе.
     */

    function callJSX(script, onSuccess) {

        if (!jsxLoaded) {

            alert(
                "Скрипт Nx ещё загружается.\n\n" +
                "Подождите секунду и попробуйте ещё раз."
            );

            return;

        }


        evalScript(
            script,
            function (result) {

                if (!result) {

                    alert(
                        "After Effects не вернул результат."
                    );

                    return;

                }


                if (
                    result.indexOf(
                        "OK"
                    ) === 0
                ) {

                    if (onSuccess) {

                        onSuccess();

                    }

                    return;

                }


                alert(
                    result
                );

            }
        );

    }


    /* =====================================================
       ADD LAYERS
       data-action:
       add-adjustment / add-text / add-solid / add-null
    ===================================================== */

    var layerButtons =
        document.querySelectorAll(
            ".layer-button"
        );


    for (
        var lb = 0;
        lb < layerButtons.length;
        lb++
    ) {

        layerButtons[lb].addEventListener(
            "click",
            function () {

                var action =
                    this.getAttribute(
                        "data-action"
                    );


                callJSX(
                    "NxAddLayers.add(" +
                    JSON.stringify(action) +
                    ");"
                );

            }
        );

    }


    /* =====================================================
       ALIGN
       data-action:
       align-left / align-horizontal-center / align-right /
       align-top / align-vertical-center / align-bottom /
       distribute-horizontal / distribute-vertical

       Цель берётся из выпадающего списка #alignTarget:
       selection / composition
    ===================================================== */

    var alignTarget =
        document.getElementById(
            "alignTarget"
        );


    var alignButtons =
        document.querySelectorAll(
            ".align-button"
        );


    if (
        alignTarget &&
        (
            settings.alignTarget === "selection" ||
            settings.alignTarget === "composition"
        )
    ) {

        alignTarget.value = settings.alignTarget;

    }


    if (alignTarget) {

        alignTarget.addEventListener(
            "change",
            function () {

                settings.alignTarget = alignTarget.value;

                saveSettings();

            }
        );

    }


    for (
        var ab = 0;
        ab < alignButtons.length;
        ab++
    ) {

        alignButtons[ab].addEventListener(
            "click",
            function () {

                var action =
                    this.getAttribute(
                        "data-action"
                    );


                var target =
                    alignTarget
                        ? alignTarget.value
                        : "composition";


                callJSX(
                    "NxAlign.run(" +
                    JSON.stringify(action) +
                    "," +
                    JSON.stringify(target) +
                    ");"
                );

            }
        );

    }


    /* =====================================================
       ANCHOR POINT
       data-action: anchor-top-left ... anchor-bottom-right
    ===================================================== */

    var anchorButtons =
        document.querySelectorAll(
            ".anchor-button"
        );


    function setActiveAnchor(button) {

        for (
            var i = 0;
            i < anchorButtons.length;
            i++
        ) {

            anchorButtons[i].classList.remove(
                "active"
            );

        }


        button.classList.add(
            "active"
        );

    }


    for (
        var nb = 0;
        nb < anchorButtons.length;
        nb++
    ) {

        anchorButtons[nb].addEventListener(
            "click",
            function () {

                var button =
                    this;


                var action =
                    button.getAttribute(
                        "data-action"
                    );


                callJSX(
                    "NxAnchor.apply(" +
                    JSON.stringify(action) +
                    ");",
                    function () {

                        setActiveAnchor(
                            button
                        );

                    }
                );

            }
        );

    }


    /* =====================================================
       CURVES
    ===================================================== */

    /*
     * Каждая кнопка — это кубическая кривая Безье
     * bezier: [x1, y1, x2, y2]  (как cubic-bezier() в CSS).
     *
     *   (x1, y1) — исходящий handle первого ключа
     *   (x2, y2) — входящий handle второго ключа
     *
     * x — доля длительности между ключами (0..1),
     * y — доля изменения значения (0..1).
     *
     * ИКОНКА и ПРИМЕНЯЕМАЯ КРИВАЯ строятся из одних
     * и тех же чисел, поэтому они всегда совпадают.
     *
     * Value Graph — рисуется сама кривая значения.
     * Speed Graph — рисуется её производная (график скорости).
     *
     * linear: true — вместо ease ключам ставится
     * линейная интерполяция.
     *
     * Названия (name) показываются при наведении.
     */

    var CURVES = {

        value: [

            { name: "Easy Out",   bezier: [0.10, 0.70, 0.25, 1] },

            { name: "Easy In",    bezier: [0.75, 0, 0.90, 0.30] },

            { name: "Speed Ramp", bezier: [0.26, 0.84, 0.74, 0.20] },

            { name: "In/Out",     bezier: [0.80, 0, 0.20, 1] },

            { name: "Linear",     bezier: [0.33, 0.33, 0.67, 0.67], linear: true }

        ],


        speed: [

            { name: "Easy In",    bezier: [0.70, 0.03, 0.90, 0] },

            { name: "Easy Out",   bezier: [0.10, 1, 0.30, 0.97] },

            { name: "In/Out",     bezier: [0.75, 0, 0.25, 1] },

            { name: "Ramp",       bezier: [0.70, 0, 0.88, 0.97] },

            { name: "Ramp Out",   bezier: [0.12, 0.03, 0.30, 1] }

        ]

    };


    /*
     * Область графика внутри иконки (viewBox 48 x 52).
     * Снизу оставлено место под название при наведении.
     */

    var ICON = {

        width: 48,

        height: 52,

        left: 10,

        right: 38,

        top: 10,

        bottom: 36

    };


    function iconX(x) {

        return ICON.left + x * (ICON.right - ICON.left);

    }


    function iconY(y) {

        return ICON.bottom - y * (ICON.bottom - ICON.top);

    }


    function round2(n) {

        return Math.round(n * 100) / 100;

    }


    function point(x, y) {

        return round2(iconX(x)) + " " + round2(iconY(y));

    }


    function wrapIcon(inner) {

        return (
            '<svg class="curve-icon" viewBox="0 0 ' +
            ICON.width + " " + ICON.height +
            '" preserveAspectRatio="xMidYMid meet">' +
            inner +
            "</svg>"
        );

    }


    function dot(cls, x, y, r) {

        return (
            '<circle class="' + cls + '" cx="' +
            round2(iconX(x)) + '" cy="' +
            round2(iconY(y)) + '" r="' + r + '"/>'
        );

    }


    function handleLine(x1, y1, x2, y2) {

        return (
            '<line class="curve-handle" x1="' +
            round2(iconX(x1)) + '" y1="' +
            round2(iconY(y1)) + '" x2="' +
            round2(iconX(x2)) + '" y2="' +
            round2(iconY(y2)) + '"/>'
        );

    }


    /* ---------- VALUE GRAPH: кривая + handles ---------- */

    function buildValueIcon(curve) {

        var b = curve.bezier;

        if (curve.linear) {

            return wrapIcon(
                '<line class="curve-path" x1="' +
                round2(iconX(0)) + '" y1="' +
                round2(iconY(0)) + '" x2="' +
                round2(iconX(1)) + '" y2="' +
                round2(iconY(1)) + '"/>' +
                dot("curve-dot", 0, 0, 2.1) +
                dot("curve-dot", 1, 1, 2.1)
            );

        }

        return wrapIcon(
            handleLine(0, 0, b[0], b[1]) +
            handleLine(1, 1, b[2], b[3]) +
            '<path class="curve-path" d="M ' + point(0, 0) +
            " C " + point(b[0], b[1]) +
            ", " + point(b[2], b[3]) +
            ", " + point(1, 1) + '"/>' +
            dot("curve-key", 0, 0, 1.6) +
            dot("curve-key", 1, 1, 1.6) +
            dot("curve-dot", b[0], b[1], 2.1) +
            dot("curve-dot", b[2], b[3], 2.1)
        );

    }


    /* ---------- SPEED GRAPH: производная кривой ---------- */

    /*
     * Скорость в точке t кривой Безье = Y'(t) / X'(t).
     * Единица = средняя скорость (линейная анимация).
     */

    function bezierSpeedPoint(b, t) {

        var u = 1 - t;

        var x =
            3 * u * u * t * b[0] +
            3 * u * t * t * b[2] +
            t * t * t;

        var dx =
            3 * u * u * b[0] +
            6 * u * t * (b[2] - b[0]) +
            3 * t * t * (1 - b[2]);

        var dy =
            3 * u * u * b[1] +
            6 * u * t * (b[3] - b[1]) +
            3 * t * t * (1 - b[3]);

        if (dx < 0.000001) {

            dx = 0.000001;

        }

        return { x: x, speed: dy / dx };

    }


    function buildSpeedIcon(curve) {

        var b = curve.bezier;

        var steps = 64;

        var samples = [];

        var maxSpeed = 0.000001;

        var i;

        for (i = 0; i <= steps; i++) {

            var p = bezierSpeedPoint(b, i / steps);

            if (p.speed > maxSpeed) {

                maxSpeed = p.speed;

            }

            samples.push(p);

        }


        /*
         * Небольшое сжатие по высоте (степень 0.8), иначе
         * у острых пиков "хвосты" были бы почти не видны.
         */

        var d = "";

        for (i = 0; i < samples.length; i++) {

            var h = Math.pow(
                Math.max(samples[i].speed, 0) / maxSpeed,
                0.8
            );

            d += (i === 0 ? "M " : " L ") +
                point(samples[i].x, h);

        }


        /*
         * Если скорость на краю графика велика —
         * дорисовываем вертикаль от нулевой линии,
         * как в референсе.
         */

        var first = Math.pow(samples[0].speed / maxSpeed, 0.8);

        var last = Math.pow(
            samples[samples.length - 1].speed / maxSpeed,
            0.8
        );

        if (first > 0.3) {

            d = "M " + point(0, 0) + " L " +
                d.substring(2);

        }

        if (last > 0.3) {

            d += " L " + point(1, 0);

        }

        return wrapIcon(
            '<path class="curve-speed" d="' + d + '"/>'
        );

    }


    /* ---------- КНОПКИ ---------- */

    function flashApplied(button) {

        button.classList.add("applied");

        setTimeout(
            function () {

                button.classList.remove("applied");

            },
            380
        );

    }


    function onCurveClick() {

        var button = this;

        var graph = button.getAttribute("data-graph");

        var index = parseInt(
            button.getAttribute("data-index"),
            10
        );

        var curve = CURVES[graph][index];

        if (!curve) {

            return;

        }

        /*
         * NxCurves.apply(bezier, linear)
         * (jsx/main.jsx)
         */

        callJSX(
            "NxCurves.apply(" +
            JSON.stringify(curve.bezier) + "," +
            (curve.linear ? "true" : "false") +
            ");",
            function () {

                flashApplied(button);

            }
        );

    }


    function buildCurveButtons() {

        var grids =
            document.querySelectorAll(
                ".curves-grid"
            );

        for (var g = 0; g < grids.length; g++) {

            var grid = grids[g];

            var graph = grid.getAttribute("data-graph");

            var list = CURVES[graph];

            if (!list) {

                continue;

            }

            for (var i = 0; i < list.length; i++) {

                var button =
                    document.createElement("button");

                button.type = "button";

                button.className =
                    "curve-button curve-button-" + graph;

                button.setAttribute("data-graph", graph);

                button.setAttribute("data-index", i);

                button.setAttribute("aria-label", list[i].name);

                button.innerHTML =
                    (
                        graph === "speed"
                            ? buildSpeedIcon(list[i])
                            : buildValueIcon(list[i])
                    ) +
                    '<span class="curve-label">' +
                    list[i].name +
                    "</span>";

                button.addEventListener(
                    "click",
                    onCurveClick
                );

                grid.appendChild(button);

            }

        }

    }


    /* ---------- ПЕРЕКЛЮЧАТЕЛЬ VALUE GRAPH / SPEED GRAPH ---------- */

    var graphSwitchButtons =
        document.querySelectorAll(
            ".curves-switch-button"
        );


    var graphPanels =
        document.querySelectorAll(
            ".curves-panel"
        );


    function switchGraph(graph) {

        var i;

        for (i = 0; i < graphSwitchButtons.length; i++) {

            if (
                graphSwitchButtons[i].getAttribute("data-graph") === graph
            ) {

                graphSwitchButtons[i].classList.add("active");

            } else {

                graphSwitchButtons[i].classList.remove("active");

            }

        }

        for (i = 0; i < graphPanels.length; i++) {

            if (
                graphPanels[i].getAttribute("data-graph") === graph
            ) {

                graphPanels[i].classList.add("active");

            } else {

                graphPanels[i].classList.remove("active");

            }

        }

    }


    for (var gs = 0; gs < graphSwitchButtons.length; gs++) {

        graphSwitchButtons[gs].addEventListener(
            "click",
            function () {

                switchGraph(
                    this.getAttribute("data-graph")
                );

            }
        );

    }


    buildCurveButtons();


    /* =====================================================
       ICONS TAB
       PNG-иконки читаются из папки /icons расширения
       (Node.js API — fs/path — доступен благодаря
       --enable-nodejs в manifest.xml). Каждая подпапка
       первого уровня внутри /icons становится отдельной
       категорией; PNG-файлы прямо в корне /icons попадают
       в раздел "Мои иконки".
    ===================================================== */

    var fs = null;
    var nodePath = null;

    try {

        fs = require("fs");
        nodePath = require("path");

    } catch (nodeError) {

        fs = null;
        nodePath = null;

    }


    function isPngFile(fileName) {

        return /\.png$/i.test(fileName);

    }


    function getDefaultIconsPath() {

        var extensionPath =
            getExtensionPath();

        if (
            !extensionPath
        ) {

            return null;

        }

        return extensionPath + "/icons";

    }


    /*
     * Если пользователь выбрал свою папку и она существует —
     * используем её. Иначе (папка не выбрана, удалена или
     * недоступна, например отключён диск) — папка icons
     * внутри расширения.
     */

    var iconsPathIsFallback = false;

    function getIconsRootPath() {

        iconsPathIsFallback = false;

        var custom = settings.iconsPath;

        if (
            custom &&
            fs
        ) {

            try {

                if (
                    fs.existsSync(custom) &&
                    fs.statSync(custom).isDirectory()
                ) {

                    return custom;

                }

            } catch (customError) {

                /* упадём на папку по умолчанию */

            }

            iconsPathIsFallback = true;

        }

        return getDefaultIconsPath();

    }


    function ensureIconsFolder(rootPath) {

        if (
            !fs ||
            !rootPath
        ) {

            return false;

        }


        try {

            if (
                !fs.existsSync(rootPath)
            ) {

                fs.mkdirSync(
                    rootPath,
                    { recursive: true }
                );

            }


            return true;

        } catch (error) {

            return false;

        }

    }


    /*
     * Сканирует /icons на глубину в один уровень:
     *
     * icons/photo.png              -> категория "Мои иконки"
     * icons/Транспорт/car.png      -> категория "Транспорт"
     *
     * Возвращает:
     * { categories: [{title, items:[{name, path}...]}...],
     *   flat: [{name, path}...] }
     */

    function scanIconsLibrary(rootPath) {

        var result = {

            categories: [],

            flat: []

        };


        if (
            !fs ||
            !nodePath ||
            !rootPath
        ) {

            return result;

        }


        var rootNames;

        try {

            rootNames =
                fs.readdirSync(rootPath);

        } catch (error) {

            return result;

        }


        rootNames.sort(function (a, b) {

            return a.localeCompare(b, "ru");

        });


        var looseItems = [];

        var i, j;


        for (i = 0; i < rootNames.length; i++) {

            var name = rootNames[i];

            var fullPath =
                nodePath.join(rootPath, name);

            var stat;

            try {

                stat =
                    fs.statSync(fullPath);

            } catch (statError) {

                continue;

            }


            if (
                stat.isFile()
            ) {

                if (
                    !isPngFile(name)
                ) {

                    continue;

                }


                var item = {

                    name: name.replace(/\.png$/i, ""),

                    path: fullPath

                };


                looseItems.push(item);

                result.flat.push(item);


            } else if (
                stat.isDirectory()
            ) {

                var subNames;

                try {

                    subNames =
                        fs.readdirSync(fullPath);

                } catch (subError) {

                    continue;

                }


                subNames.sort(function (a, b) {

                    return a.localeCompare(b, "ru");

                });


                var catItems = [];


                for (j = 0; j < subNames.length; j++) {

                    var subName = subNames[j];

                    if (
                        !isPngFile(subName)
                    ) {

                        continue;

                    }


                    var subFullPath =
                        nodePath.join(fullPath, subName);

                    var subStat;

                    try {

                        subStat =
                            fs.statSync(subFullPath);

                    } catch (subStatError) {

                        continue;

                    }


                    if (
                        !subStat.isFile()
                    ) {

                        continue;

                    }


                    catItems.push({

                        name: subName.replace(/\.png$/i, ""),

                        path: subFullPath

                    });

                }


                if (
                    catItems.length
                ) {

                    result.categories.push({

                        title: name,

                        items: catItems

                    });


                    for (j = 0; j < catItems.length; j++) {

                        result.flat.push(catItems[j]);

                    }

                }

            }

        }


        if (
            looseItems.length
        ) {

            result.categories.unshift({

                title: "Мои иконки",

                items: looseItems

            });

        }


        return result;

    }


    /*
     * Превращает путь файловой системы в file:// URL,
     * пригодный для src=""; безопасно кодирует пробелы,
     * кириллицу и другие небезопасные символы.
     */

    function pathToFileUrl(fsPath) {

        var normalized =
            fsPath.replace(/\\/g, "/");


        if (
            normalized.charAt(0) !== "/"
        ) {

            normalized = "/" + normalized;

        }


        return (
            "file://" +
            encodeURI(normalized).replace(/#/g, "%23")
        );

    }


    function clearChildren(node) {

        while (
            node.firstChild
        ) {

            node.removeChild(
                node.firstChild
            );

        }

    }


    function flashIconApplied(button) {

        button.classList.add("applied");

        setTimeout(
            function () {

                button.classList.remove("applied");

            },
            260
        );

    }


    function addIconLayer(item, button) {

        callJSX(
            "NxIcons.add(" +
            JSON.stringify(item.path) +
            ");",
            function () {

                if (button) {

                    flashIconApplied(button);

                }

            }
        );

    }


    function buildIconButton(item) {

        var button =
            document.createElement("button");

        button.type = "button";
        button.className = "icon-button";
        button.title = item.name;


        var img =
            document.createElement("img");

        img.className = "icon-png";
        img.src = pathToFileUrl(item.path);
        img.alt = item.name;
        img.draggable = false;


        var tip =
            document.createElement("span");

        tip.className = "icon-name-tip";
        tip.textContent = item.name;


        button.appendChild(img);
        button.appendChild(tip);


        button.addEventListener(
            "click",
            function () {

                addIconLayer(item, button);

            }
        );


        return button;

    }


    var iconCategoriesRoot =
        document.getElementById("iconCategories");


    var iconsLibrary = {

        categories: [],

        flat: []

    };


    var iconsRootPath = null;


    function buildIconCategories() {

        if (
            !iconCategoriesRoot
        ) {

            return;

        }


        clearChildren(iconCategoriesRoot);


        if (
            !iconsLibrary.categories.length
        ) {

            var empty =
                document.createElement("div");

            empty.className = "icons-empty";

            empty.textContent =
                fs
                    ? "В выбранной папке нет PNG-иконок — перетащите PNG в поле Import Icon."
                    : "Node.js API недоступен в этой сборке CEP.";

            iconCategoriesRoot.appendChild(empty);

            return;

        }


        var i, j;


        for (i = 0; i < iconsLibrary.categories.length; i++) {

            var cat = iconsLibrary.categories[i];

            var section =
                document.createElement("div");

            section.className = "icons-section";


            var title =
                document.createElement("div");

            title.className = "icons-section-title";
            title.textContent = cat.title;

            section.appendChild(title);


            var grid =
                document.createElement("div");

            grid.className = "icons-grid";


            for (j = 0; j < cat.items.length; j++) {

                grid.appendChild(
                    buildIconButton(cat.items[j])
                );

            }


            section.appendChild(grid);

            iconCategoriesRoot.appendChild(section);

        }

    }


    var iconSearchInput =
        document.getElementById("iconSearchInput");

    var iconSearchButton =
        document.getElementById("iconSearchButton");

    var iconSearchResults =
        document.getElementById("iconSearchResults");

    var iconSearchGrid =
        document.getElementById("iconSearchGrid");


    function runIconSearch() {

        if (
            !iconSearchInput
        ) {

            return;

        }


        var query =
            iconSearchInput.value
                .trim()
                .toLowerCase();


        if (
            !query
        ) {

            iconSearchResults.style.display = "none";
            iconCategoriesRoot.style.display = "";

            return;

        }


        iconCategoriesRoot.style.display = "none";
        iconSearchResults.style.display = "";

        clearChildren(iconSearchGrid);


        var i;
        var found = 0;


        for (i = 0; i < iconsLibrary.flat.length; i++) {

            if (
                iconsLibrary.flat[i].name
                    .toLowerCase()
                    .indexOf(query) !== -1
            ) {

                iconSearchGrid.appendChild(
                    buildIconButton(iconsLibrary.flat[i])
                );

                found++;

            }

        }


        if (
            !found
        ) {

            var empty =
                document.createElement("div");

            empty.className = "icons-empty";
            empty.textContent = "Ничего не найдено";

            iconSearchGrid.appendChild(empty);

        }

    }


    if (iconSearchButton) {

        iconSearchButton.addEventListener(
            "click",
            runIconSearch
        );

    }


    if (iconSearchInput) {

        iconSearchInput.addEventListener(
            "keydown",
            function (event) {

                if (event.key === "Enter") {

                    runIconSearch();

                }

            }
        );


        /*
         * очистили поле — сразу возвращаемся
         * к списку категорий
         */

        iconSearchInput.addEventListener(
            "input",
            function () {

                if (!this.value.trim()) {

                    runIconSearch();

                }

            }
        );

    }


    var iconsFolderPathLabel =
        document.getElementById("iconsFolderPath");

    var chooseIconsFolderButton =
        document.getElementById("chooseIconsFolderButton");

    var resetIconsFolderButton =
        document.getElementById("resetIconsFolderButton");


    function updateIconsFolderLabel() {

        if (
            !iconsFolderPathLabel
        ) {

            return;

        }

        var shown = iconsRootPath || "";

        iconsFolderPathLabel.classList.remove("warning");

        if (
            iconsPathIsFallback
        ) {

            shown =
                "Папка недоступна: " + settings.iconsPath;

            iconsFolderPathLabel.classList.add("warning");

        }

        iconsFolderPathLabel.textContent =
            "\u200E" + shown;

        iconsFolderPathLabel.title =
            iconsPathIsFallback
                ? shown + "\n(сейчас используется папка по умолчанию: " +
                  iconsRootPath + ")"
                : shown;

    }


    function refreshIconsLibrary() {

        iconsRootPath =
            getIconsRootPath();

        updateIconsFolderLabel();


        if (
            iconsRootPath
        ) {

            ensureIconsFolder(iconsRootPath);

        }


        iconsLibrary =
            scanIconsLibrary(iconsRootPath);


        buildIconCategories();


        if (
            iconSearchInput &&
            iconSearchInput.value.trim()
        ) {

            runIconSearch();

        }

    }


    /* =====================================================
       ИМПОРТ PNG-ИКОНКИ
       Два способа, не выходя из папки расширения:

       1. Перетащить PNG прямо на область importIconZone.

       2. Нажать на неё — откроется нативный диалог выбора
          файла средствами CEP/After Effects (без ручного
          похода в файловый менеджер к папке скрипта),
          выбранные PNG копируются в /icons.
    ===================================================== */

    var importIconZone =
        document.getElementById("importIconZone");


    function sanitizeFileName(name) {

        return name
            .replace(/[\\/:*?"<>|]/g, "-")
            .trim();

    }


    function uniqueDestPath(folder, fileName) {

        var base =
            fileName.replace(/\.png$/i, "");

        var candidate =
            nodePath.join(folder, base + ".png");

        var n = 1;


        while (
            fs.existsSync(candidate)
        ) {

            n++;

            candidate =
                nodePath.join(
                    folder,
                    base + " " + n + ".png"
                );

        }


        return candidate;

    }


    /*
     * items: [{ name, path }, ...] — исходные файлы
     * ГДЕ-ТО на диске (не обязательно в /icons).
     * Копируем каждый в папку /icons расширения.
     */

    function importPngItems(items) {

        if (
            !fs ||
            !nodePath
        ) {

            alert(
                "Node.js API недоступен — импорт иконок " +
                "невозможен в этой сборке CEP."
            );

            return;

        }


        if (
            !iconsRootPath
        ) {

            iconsRootPath =
                getIconsRootPath();

        }


        if (
            !iconsRootPath ||
            !ensureIconsFolder(iconsRootPath)
        ) {

            alert(
                "Не удалось найти или создать " +
                "папку с иконками."
            );

            return;

        }


        var imported = 0;
        var skipped = 0;
        var i;


        for (i = 0; i < items.length; i++) {

            var entry = items[i];


            if (
                !entry ||
                !entry.path ||
                !isPngFile(entry.name || entry.path)
            ) {

                skipped++;

                continue;

            }


            /*
             * Если пользователь выбрал файл, который
             * и так уже лежит внутри /icons (например,
             * повторно), просто пропускаем копирование.
             */

            if (
                nodePath.resolve(entry.path).indexOf(
                    nodePath.resolve(iconsRootPath)
                ) === 0
            ) {

                skipped++;

                continue;

            }


            try {

                var destPath =
                    uniqueDestPath(
                        iconsRootPath,
                        sanitizeFileName(entry.name)
                    );

                fs.copyFileSync(entry.path, destPath);

                imported++;

            } catch (copyError) {

                skipped++;

            }

        }


        if (
            imported > 0
        ) {

            refreshIconsLibrary();


            if (
                importIconZone
            ) {

                importIconZone.classList.add("applied");

                setTimeout(
                    function () {

                        importIconZone.classList.remove(
                            "applied"
                        );

                    },
                    700
                );

            }

        }


        if (
            skipped > 0 &&
            imported === 0
        ) {

            alert(
                "Не удалось импортировать иконку(и).\n\n" +
                "Принимаются только PNG-файлы."
            );

        } else if (
            skipped > 0
        ) {

            alert(
                "Импортировано: " + imported +
                ".\nПропущено (не PNG): " + skipped
            );

        }

    }


    /*
     * Файлы, перетащенные (drag & drop) в CEP с включённым
     * Node.js, содержат абсолютный путь в свойстве .path —
     * превращаем FileList в единый формат { name, path }.
     */

    function filesToItems(fileList) {

        var items = [];
        var i;


        for (i = 0; i < fileList.length; i++) {

            var file = fileList[i];


            if (
                file &&
                file.path
            ) {

                items.push({

                    name: file.name,

                    path: file.path

                });

            }

        }


        return items;

    }


    /*
     * Нативный диалог выбора файла средствами самого CEP
     * (window.cep.fs.showOpenDialogEx) — открывается прямо
     * поверх After Effects, ходить в папку скрипта вручную
     * не нужно: выбранный PNG откуда угодно на диске просто
     * копируется в /icons.
     */

    function pickPngFilesNative() {

        if (
            !window.cep ||
            !window.cep.fs ||
            !window.cep.fs.showOpenDialogEx
        ) {

            alert(
                "Диалог выбора файла недоступен в этой " +
                "сборке CEP.\n\n" +
                "Перетащите PNG-файл на кнопку Import Icon."
            );

            return;

        }


        var result =
            window.cep.fs.showOpenDialogEx(
                true,
                false,
                "Выберите PNG-иконку",
                "",
                ["png"]
            );


        if (
            !result ||
            result.err ||
            !result.data ||
            !result.data.length
        ) {

            return;

        }


        var items = [];
        var i;


        for (i = 0; i < result.data.length; i++) {

            var filePath = result.data[i];

            var fileName =
                nodePath
                    ? nodePath.basename(filePath)
                    : filePath.split(/[\\/]/).pop();


            items.push({

                name: fileName,

                path: filePath

            });

        }


        importPngItems(items);

    }


    if (importIconZone) {

        importIconZone.addEventListener(
            "click",
            pickPngFilesNative
        );


        importIconZone.addEventListener(
            "dragover",
            function (event) {

                event.preventDefault();

                importIconZone.classList.add("dragover");

            }
        );


        importIconZone.addEventListener(
            "dragleave",
            function () {

                importIconZone.classList.remove("dragover");

            }
        );


        importIconZone.addEventListener(
            "drop",
            function (event) {

                event.preventDefault();

                importIconZone.classList.remove("dragover");


                var files =
                    event.dataTransfer
                        ? event.dataTransfer.files
                        : null;


                if (
                    !files ||
                    !files.length
                ) {

                    return;

                }


                importPngItems(
                    filesToItems(files)
                );

            }
        );

    }


    /* =====================================================
       ВЫБОР ПАПКИ С ИКОНКАМИ
       Открывает системный проводник (Windows) / Finder (macOS).
       Показываются только папки.
    ===================================================== */

    function pickIconsFolder() {

        if (
            !window.cep ||
            !window.cep.fs ||
            !window.cep.fs.showOpenDialogEx
        ) {

            alert(
                "Диалог выбора папки недоступен в этой сборке CEP."
            );

            return;

        }


        var startPath =
            iconsRootPath || "";

        var result =
            window.cep.fs.showOpenDialogEx(
                false,
                true,
                "Выберите папку с иконками",
                startPath,
                []
            );


        if (
            !result ||
            result.err ||
            !result.data ||
            !result.data.length
        ) {

            /* пользователь закрыл окно — ничего не меняем */

            return;

        }


        var chosen =
            String(result.data[0])
                .replace(/\\/g, "/")
                .replace(/\/+$/, "");


        if (!chosen) {

            return;

        }


        settings.iconsPath = chosen;

        saveSettings();

        refreshIconsLibrary();

    }


    if (chooseIconsFolderButton) {

        chooseIconsFolderButton.addEventListener(
            "click",
            pickIconsFolder
        );

    }


    if (resetIconsFolderButton) {

        resetIconsFolderButton.addEventListener(
            "click",
            function () {

                settings.iconsPath = "";

                saveSettings();

                refreshIconsLibrary();

            }
        );

    }


    refreshIconsLibrary();


    /* =====================================================
       ПОГОДА TAB

       1) Грузит нужные страницы pogoda.by по очереди через
          УСТАНОВЛЕННЫЙ НА КОМПЬЮТЕРЕ Chrome/Edge в
          headless-режиме (отдельный процесс, запускается
          через Node child_process). Сайт — SPA, рисует
          таблицы JS-ом уже в браузере, поэтому обычный
          HTTP-запрос отдаёт пустой каркас; iframe внутри
          самой панели тоже не подошёл — там это блокирует
          межсайтовая политика безопасности (SOP), и флаг
          --disable-web-security внутри CEP на практике не
          снимает это ограничение. Headless-браузер как
          отдельный процесс обходит оба этих ограничения:
          это уже не iframe внутри нашей страницы, а просто
          независимый браузер, который открывает URL и
          отдаёт итоговый HTML через --dump-dom.

       2) Из полученного HTML строится DOM (DOMParser) и
          из него достаются значения — те же функции разбора
          таблиц, что работали бы и с живым iframe.

       3) Заполняет шаблон templates/weather-template.docx
          (структура файла не меняется — правятся только
          текстовые значения внутри уже существующих ячеек
          и один абзац с датой) через мини-движок чтения/
          записи .docx (ZIP) на чистом Node, без npm-пакетов.

       4) Предлагает сохранить результат через нативный
          диалог CEP (как и выбор папки для иконок).

       ВАЖНО: разбор страниц сайта (ниже, секция ПАРСЕРЫ)
       написан по шаблону документа и общим предположениям
       о структуре таблиц на pogoda.by — сайт не получилось
       проверить вживую (SPA, отдаёт пустой HTML на простой
       запрос). После первого реального запуска в AE
       весьма вероятно потребуется подправить регулярки
       по структуре страниц сайта.
    ===================================================== */

    var SYNOPTIC_URL =
        "https://pogoda.by/weather/synoptic";

    var MINSK_WEEK_URL =
        "https://pogoda.by/weather/numerical-weather-day/26850";

    var WEATHER_REGIONS = [

        {
            key: "brest",
            name: "Брест",
            humidityUrl: "https://pogoda.by/weather/numerical-weather-2/33008"
        },

        {
            key: "vitebsk",
            name: "Витебск",
            humidityUrl: "https://pogoda.by/weather/numerical-weather-2/26666"
        },

        {
            key: "gomel",
            name: "Гомель",
            humidityUrl: "https://pogoda.by/weather/numerical-weather-2/33041"
        },

        {
            key: "grodno",
            name: "Гродно",
            humidityUrl: "https://pogoda.by/weather/numerical-weather-2/26820"
        },

        {
            key: "mogilev",
            name: "Могилев",
            humidityUrl: "https://pogoda.by/weather/numerical-weather-2/26862"
        },

        {
            key: "minsk",
            name: "Минск",
            humidityUrl: "https://pogoda.by/weather/numerical-weather-2/26851"
        }

    ];

    var WEATHER_EUROPE_CITIES = [

        { name: "Москва", url: "https://pogoda.by/weather/numerical-weather-day/27612" },

        { name: "Киев", url: "https://pogoda.by/weather/numerical-weather-day/33345" },

        { name: "Варшава", url: "https://pogoda.by/weather/numerical-weather-day/12372" },

        { name: "Вильнюс", url: "https://pogoda.by/weather/numerical-weather-day/26730" },

        { name: "Рига", url: "https://pogoda.by/weather/numerical-weather-day/26422" },

        { name: "Таллин", url: "https://pogoda.by/weather/numerical-weather-day/26038" }

    ];


    var WEATHER_MONTHS_GEN = [
        "января", "февраля", "марта", "апреля", "мая", "июня",
        "июля", "августа", "сентября", "октября", "ноября", "декабря"
    ];

    var WEATHER_WEEKDAYS = [
        "воскресенье", "понедельник", "вторник", "среда",
        "четверг", "пятница", "суббота"
    ];


    /* =====================================================
       DOM
    ===================================================== */

    var weatherDayInput =
        document.getElementById("weatherDayInput");

    var weatherGenerateButton =
        document.getElementById("weatherGenerateButton");

    var weatherStatusEl =
        document.getElementById("weatherStatus");

    function setWeatherStatus(text, isError, isDone) {

        if (!weatherStatusEl) { return; }

        weatherStatusEl.style.display = "";
        weatherStatusEl.textContent = text;

        weatherStatusEl.classList.toggle("is-error", !!isError);
        weatherStatusEl.classList.toggle("is-done", !!isDone);

    }


    /* =====================================================
       ДАТА / ДЕНЬ НЕДЕЛИ ПО-РУССКИ
       Месяц и год — текущие; меняется только число
       (его вводит пользователь).
    ===================================================== */

    function buildDateForDay(day) {

        var now = new Date();

        return new Date(now.getFullYear(), now.getMonth(), day);

    }


    function formatRuDateHeader(date) {

        return (
            "Погода на " +
            date.getDate() + " " +
            WEATHER_MONTHS_GEN[date.getMonth()] + " "
        );

    }


    /* =====================================================
       ПОСЛЕДОВАТЕЛЬНОЕ ВЫПОЛНЕНИЕ ПРОМИСОВ
    ===================================================== */

    function runSequential(items, taskFn) {

        var results = [];
        var i = 0;

        function next() {

            if (i >= items.length) {

                return Promise.resolve(results);

            }

            var item = items[i];
            i++;

            return taskFn(item, i - 1).then(function (result) {

                results.push(result);

                return next();

            });

        }

        return next();

    }


    /* =====================================================
       HEADLESS CHROME/EDGE — ПОИСК БРАУЗЕРА НА ДИСКЕ
    ===================================================== */

    var weatherChildProcess = null;
    var weatherOs = null;

    try {

        weatherChildProcess = require("child_process");
        weatherOs = require("os");

    } catch (requireError) {

        weatherChildProcess = null;
        weatherOs = null;

    }


    var weatherBrowserPathCache = null;


    function findHeadlessBrowserPath() {

        if (weatherBrowserPathCache) {

            return weatherBrowserPathCache;

        }

        if (!fs) {

            return null;

        }

        var candidates = [];
        var platform = process.platform;

        if (platform === "win32") {

            var pf86 = process.env["ProgramFiles(x86)"] || "";
            var pf = process.env["ProgramFiles"] || "";
            var localAppData = process.env["LOCALAPPDATA"] || "";

            candidates = [

                pf86 + "\\Microsoft\\Edge\\Application\\msedge.exe",
                pf + "\\Microsoft\\Edge\\Application\\msedge.exe",
                pf86 + "\\Google\\Chrome\\Application\\chrome.exe",
                pf + "\\Google\\Chrome\\Application\\chrome.exe",
                localAppData + "\\Google\\Chrome\\Application\\chrome.exe",
                pf86 + "\\Chromium\\Application\\chrome.exe"

            ];

        } else if (platform === "darwin") {

            candidates = [

                "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
                "/Applications/Chromium.app/Contents/MacOS/Chromium"

            ];

        } else {

            candidates = [

                "/usr/bin/google-chrome",
                "/usr/bin/google-chrome-stable",
                "/usr/bin/chromium-browser",
                "/usr/bin/chromium",
                "/usr/bin/microsoft-edge"

            ];

        }

        var i;

        for (i = 0; i < candidates.length; i++) {

            try {

                if (candidates[i] && fs.existsSync(candidates[i])) {

                    weatherBrowserPathCache = candidates[i];

                    return weatherBrowserPathCache;

                }

            } catch (checkError) {}

        }

        return null;

    }


    /* =====================================================
       ЗАГРУЗКА СТРАНИЦЫ ЧЕРЕЗ HEADLESS-БРАУЗЕР

       Запускает НАСТОЯЩИЙ установленный на компьютере
       Chrome/Edge отдельным процессом с флагом --dump-dom:
       браузер сам открывает страницу, выполняет её JS
       (--virtual-time-budget даёт время на дорисовку SPA)
       и печатает получившийся HTML в stdout. Никаких
       cross-origin ограничений тут нет — это не iframe
       внутри нашей страницы, а независимый процесс.
    ===================================================== */

    /*
     * Уникальная временная папка профиля на КАЖДЫЙ запуск:
     * при общем профиле следующий запуск Edge мог упасть,
     * пока предыдущий процесс ещё не освободил его (так и
     * вышло на второй странице подряд).
     */

    function weatherMakeProfileDir() {

        if (!weatherOs || !nodePath) { return null; }

        try {

            return nodePath.join(
                weatherOs.tmpdir(),
                "nx-weather-headless-" +
                new Date().getTime() + "-" +
                Math.floor(Math.random() * 1000000)
            );

        } catch (e) {

            return null;

        }

    }


    /*
     * Чистим профиль с задержкой (процессу Edge нужно время
     * закрыть файлы) и молча — не критично, если не вышло.
     */

    function weatherRemoveDirLater(dir) {

        if (!dir || !fs) { return; }

        setTimeout(function () {

            try {

                if (fs.rmSync) {

                    fs.rmSync(dir, { recursive: true, force: true });

                } else if (fs.rmdirSync) {

                    fs.rmdirSync(dir, { recursive: true });

                }

            } catch (e) {}

        }, 3000);

    }


    function weatherLooksLikeFullHtml(text) {

        return (
            !!text &&
            text.length > 500 &&
            text.indexOf("</html>") !== -1
        );

    }


    function loadRenderedDocument(url, budgetMs) {

        return new Promise(function (resolve, reject) {

            if (!weatherChildProcess) {

                reject(new Error(
                    "Node child_process недоступен в этой сборке CEP."
                ));

                return;

            }

            var browserPath = findHeadlessBrowserPath();

            if (!browserPath) {

                reject(new Error(
                    "Не нашёл установленный Chrome или Edge на " +
                    "компьютере (нужен для рендера JS-страниц сайта)."
                ));

                return;

            }

            var MAX_ATTEMPTS = 3;


            function attempt(n) {

                var userDataDir = weatherMakeProfileDir();

                var args = [

                    "--headless",
                    "--disable-gpu",
                    "--no-sandbox",
                    "--hide-scrollbars",
                    "--disable-extensions",
                    "--disable-background-networking",
                    "--disable-component-update",
                    "--disable-sync",
                    "--no-first-run",
                    "--no-default-browser-check",
                    "--virtual-time-budget=" + (budgetMs || 7000),
                    "--dump-dom"

                ];

                if (userDataDir) {

                    args.push("--user-data-dir=" + userDataDir);

                }

                args.push(url);

                weatherChildProcess.execFile(
                    browserPath,
                    args,
                    {

                        maxBuffer: 1024 * 1024 * 25,

                        timeout: 45000

                    },
                    function (error, stdout) {

                        weatherRemoveDirLater(userDataDir);

                        var html = stdout ? String(stdout) : "";

                        /*
                         * Если HTML пришёл целиком — берём его,
                         * даже если процесс завершился с ошибкой
                         * (Edge в headless иногда выходит с
                         * ненулевым кодом уже ПОСЛЕ вывода DOM).
                         */

                        if (weatherLooksLikeFullHtml(html)) {

                            try {

                                var parser = new DOMParser();

                                resolve(
                                    parser.parseFromString(html, "text/html")
                                );

                            } catch (parseError) {

                                reject(parseError);

                            }

                            return;

                        }

                        if (n < MAX_ATTEMPTS) {

                            setTimeout(function () {

                                attempt(n + 1);

                            }, 1500);

                            return;

                        }

                        var details = "";

                        if (error) {

                            details =
                                " (код: " + error.code +
                                ", сигнал: " + error.signal +
                                (error.killed ? ", убит по таймауту" : "") +
                                ")";

                        }

                        reject(new Error(
                            "Headless-браузер не смог открыть " + url +
                            " после " + MAX_ATTEMPTS + " попыток" +
                            details + "." +
                            (html
                                ? " Получено " + html.length +
                                  " симв., но это не полный HTML."
                                : " Ответ пустой.")
                        ));

                    }
                );

            }

            attempt(1);

        });

    }


    /* =====================================================
       ПАРСЕРЫ
       Сначала пытаемся разобрать настоящие <table> на
       странице; если не вышло — грубый текстовый фоллбэк
       по textContent. См. примечание в шапке блока.
    ===================================================== */

    /*
     * Короткая диагностическая сводка по загруженной
     * странице — сколько в ней <table>, сколько текста,
     * и превью первых символов. Логируем её на КАЖДОМ
     * шаге, чтобы при сбое сразу было видно, пришёл ли
     * вообще контент, а не гадать вслепую.
     */

    function weatherNormalizeSpace(s) {

        return (s || "").replace(/\s+/g, " ").trim();

    }


    function collectRenderedTables(doc) {

        var tables = [];
        var tableEls = doc.querySelectorAll("table");
        var i, j, k;

        for (i = 0; i < tableEls.length; i++) {

            var rows = [];
            var trEls = tableEls[i].querySelectorAll("tr");

            for (j = 0; j < trEls.length; j++) {

                var cells = [];
                var cellEls = trEls[j].querySelectorAll("th,td");

                for (k = 0; k < cellEls.length; k++) {

                    cells.push(
                        weatherNormalizeSpace(cellEls[k].textContent)
                    );

                }

                if (cells.length) { rows.push(cells); }

            }

            if (rows.length) { tables.push(rows); }

        }

        return tables;

    }


    /*
     * Реальная разметка pogoda.by/weather/synoptic (проверено
     * вживую, 18.10.2026): на каждый город — отдельный <tbody>:
     *
     *   <tr><td class="title-city" colspan="5">Брест</td></tr>
     *   <tr> ...данные НОЧЬ... (5 <td>: время/период, иконка,
     *        температура, ветер+направление, порывы) </tr>
     *   <tr><td colspan="5"><div>описание ночи</div></td></tr>
     *   <tr> ...данные ДЕНЬ... (та же структура) </tr>
     *   <tr><td colspan="5"><div>описание дня</div></td></tr>
     *
     * Температура — диапазон: <div class="temperature">
     *   <span class="max">+6</span>..<span class="max">+8</span>
     * </div>
     *
     * Ветер — <div class="notranslate">4-9</div>
     *   <div class="parameter">северный</div>
     */

    /*
     * Канонический словарь слов для полей "Облачность" /
     * "Осадки" / "Облачность, осадки" — только эти слова
     * и никакие другие (они должны совпадать с пунктами
     * выпадающего списка в самом проекте After Effects).
     */

    var WEATHER_CLOUD_WORD_CLEAR = "Ясно";
    var WEATHER_CLOUD_WORD_PARTLY = "Переменная облачность";
    var WEATHER_CLOUD_WORD_CLOUDY = "Облачно";
    var WEATHER_CLOUD_WORD_OVERCAST = "Пасмурно";

    var WEATHER_PRECIP_WORD_NONE = "Без существенных осадков";
    var WEATHER_PRECIP_WORD_LIGHT_RAIN = "Слабый Дождь";
    var WEATHER_PRECIP_WORD_RAIN = "Дождь";
    var WEATHER_PRECIP_WORD_STORM = "Гроза";
    var WEATHER_PRECIP_WORD_SNOW = "Снег";
    var WEATHER_PRECIP_WORD_WET_SNOW = "Мокрый Снег";
    /*
     * Берёт из текста синоптика ("Переменная облачность.",
     * "Облачно.", "Ясно.", "Малооблачно.", "Облачно с
     * прояснениями." и т.п.) одно из канонических слов для
     * поля "Облачность".
     *
     * Порядок проверок важен: "малооблачно" и "прояснен"
     * содержат в себе "облачно"/"ясн", поэтому проверяются
     * РАНЬШЕ общих вариантов.
     */

    function classifyCloudWord(cloudText) {

        var t = (cloudText || "").toLowerCase();

        if (
            t.indexOf("малооблачн") !== -1 ||
            t.indexOf("прояснен") !== -1 ||
            t.indexOf("перемен") !== -1
        ) {

            return WEATHER_CLOUD_WORD_PARTLY;

        }

        if (t.indexOf("ясн") !== -1) {

            return WEATHER_CLOUD_WORD_CLEAR;

        }

        if (t.indexOf("пасмурн") !== -1) {

            return WEATHER_CLOUD_WORD_OVERCAST;

        }

        return WEATHER_CLOUD_WORD_CLOUDY;

    }


    /*
     * "Общие" осадки без уточнения вида ("Продолжительные
     * осадки", "Кратковременные осадки", просто "осадки")
     * — вид определяем по температуре: мороз -> снег,
     * около нуля -> мокрый снег, иначе дождь. Слабые /
     * кратковременные — "Слабый Дождь".
     */

    function weatherPrecipByTemp(isLight, tempNum) {

        if (typeof tempNum === "number") {

            if (tempNum <= 0) {

                return WEATHER_PRECIP_WORD_SNOW;

            }

            if (tempNum <= 2) {

                return WEATHER_PRECIP_WORD_WET_SNOW;

            }

        }

        return isLight
            ? WEATHER_PRECIP_WORD_LIGHT_RAIN
            : WEATHER_PRECIP_WORD_RAIN;

    }


    function weatherHasRainWord(t) {

        return (
            t.indexOf("дожд") !== -1 ||
            t.indexOf("ливен") !== -1 ||
            t.indexOf("ливн") !== -1
        );

    }


    /*
     * Берёт из текста синоптика про осадки ("Без существенных
     * осадков...", "Возможен небольшой дождь...", "Дождь.",
     * "Гроза.", "Снег.", "Продолжительные осадки." и т.п.)
     * одно из канонических слов для поля "Осадки".
     * tempNum (необязательно) — дневная температура, нужна
     * только чтобы отличить снег/дождь у "просто осадков".
     */

    function classifyPrecipWord(precipText, tempNum) {

        var t = (precipText || "").toLowerCase();

        if (t.indexOf("гроз") !== -1) {

            return WEATHER_PRECIP_WORD_STORM;

        }

        if (t.indexOf("мокр") !== -1 && t.indexOf("снег") !== -1) {

            return WEATHER_PRECIP_WORD_WET_SNOW;

        }

        /* "дождь со снегом", "снег с дождём" — это мокрый снег */
        if (t.indexOf("снег") !== -1 && weatherHasRainWord(t)) {
            return WEATHER_PRECIP_WORD_WET_SNOW;
        }
        if (t.indexOf("снег") !== -1) {
            return WEATHER_PRECIP_WORD_SNOW;
        }
        var isLight =
            t.indexOf("слаб") !== -1 ||
            t.indexOf("небольш") !== -1 ||
            t.indexOf("незначительн") !== -1 ||
            t.indexOf("кратковремен") !== -1;

        if (weatherHasRainWord(t)) {

            return isLight
                ? WEATHER_PRECIP_WORD_LIGHT_RAIN
                : WEATHER_PRECIP_WORD_RAIN;

        }

        if (
            t.indexOf("без существенных осадков") !== -1 ||
            t.indexOf("без осадков") !== -1
        ) {

            return WEATHER_PRECIP_WORD_NONE;

        }

        if (t.indexOf("осад") !== -1) {

            return weatherPrecipByTemp(isLight, tempNum);

        }

        return WEATHER_PRECIP_WORD_NONE;

    }


    /*
     * Классификация ОДНОЙ подписи погоды, как она пишется на
     * сайте у иконки ("Облачно", "Малооблачно",
     * "Продолжительные осадки", "Ясно", "Гроза"...), сразу
     * в одно слово словаря "Название Погоды". Если подпись
     * не распознана — null (тогда вызывающий код использует
     * запасной расчёт по осадкам в мм).
     */

    function classifyWeatherText(text, tempNum) {

        var t = (text || "").toLowerCase();

        if (!t.replace(/\s+/g, "")) { return null; }

        if (
            t.indexOf("осад") !== -1 ||
            t.indexOf("снег") !== -1 ||
            t.indexOf("гроз") !== -1 ||
            weatherHasRainWord(t)
        ) {

            var precip = classifyPrecipWord(t, tempNum);

            return (precip === WEATHER_PRECIP_WORD_NONE) ? null : precip;

        }

        if (
            t.indexOf("облачн") !== -1 ||
            t.indexOf("ясн") !== -1 ||
            t.indexOf("пасмурн") !== -1 ||
            t.indexOf("перемен") !== -1 ||
            t.indexOf("прояснен") !== -1
        ) {

            return classifyCloudWord(t);

        }

        return null;

    }


    /*
     * Страницы "неделя"/"Европа" не дают текстового описания
     * облачности (только иконку без подписи) — только
     * количество осадков в мм и температуру. Поэтому для
     * объединённого поля "Облачность, осадки" классификация
     * грубее: по факту наличия осадков и температуре (снег
     * при заморозках, иначе дождь).
     */

    function classifyCombinedWeatherWord(precipMm, tempMaxNum) {

        if (!(precipMm > 0)) {

            return WEATHER_CLOUD_WORD_PARTLY;

        }

        var isFreezing =
            (typeof tempMaxNum === "number" && tempMaxNum <= 0);

        var isNearFreezing =
            (typeof tempMaxNum === "number" && tempMaxNum > 0 && tempMaxNum <= 2);

        if (isFreezing) {

            return WEATHER_PRECIP_WORD_SNOW;

        }

        if (isNearFreezing) {

            return WEATHER_PRECIP_WORD_WET_SNOW;

        }

        if (precipMm < 5) {

            return WEATHER_PRECIP_WORD_LIGHT_RAIN;

        }

        return WEATHER_PRECIP_WORD_RAIN;

    }


    /*
     * Слово погоды для плашки: значимые осадки, иначе состояние
     * облачности (то же правило, что и в After Effects для плашек
     * областей — jsx/main.jsx, pickRegionDropdownWord).
     */
    function weatherRegionWord(cloud, precip) {
        var p = (precip || "").toLowerCase();
        if (p && p.indexOf("без существенных осадков") === -1) {
            return precip;
        }
        return cloud || "";
    }

    /*
     * Первый день недели по Минску берём не со страницы недели,
     * а из данных областей (строка «Минск»): погода на сегодня там
     * точнее. Остальные дни недели остаются как есть. Дата
     * (dateLabel) не меняется.
     */
    function weatherFirstDayFromMinskRegion(data) {
        var minsk = data.regions && data.regions.minsk;
        var first = data.week && data.week[0];
        if (!minsk || !first) { return false; }
        var word = weatherRegionWord(minsk.cloud, minsk.precip);
        if (!word && !minsk.tempNight && !minsk.tempDay) { return false; }
        if (word) { first.cloudPrecip = word; }
        if (minsk.tempNight) { first.tempNight = minsk.tempNight; }
        if (minsk.tempDay) { first.tempDay = minsk.tempDay; }
        first.sky = weatherSkyFromWord(minsk.cloud);
        first.precipRaw = minsk.precipRaw || "";
        first.source = "данные областей (Минск)";
        first.estimated = false;
        return true;
    }

    function weatherParsePrecipMm(text) {

        var m = (text || "").match(/([\d.,]+)\s*мм/);

        if (!m) { return 0; }

        return parseFloat(m[1].replace(",", ".")) || 0;

    }


    function weatherParseTempNumber(text) {

        if (!text) { return null; }

        var m = text.match(/([+\-]?\d+)/);

        return m ? parseInt(m[1], 10) : null;

    }


    function weatherAverage(nums) {

        if (!nums.length) { return null; }

        var sum = 0;
        var i;

        for (i = 0; i < nums.length; i++) { sum += nums[i]; }

        return sum / nums.length;

    }


    function weatherPickRandom(arr) {

        if (!arr.length) { return null; }

        return arr[Math.floor(Math.random() * arr.length)];

    }


    function weatherFormatSignedTemp(n) {

        if (n > 0) { return "+" + n; }

        return String(n);

    }


    /*
     * Сайт отдаёт скользящее окно дней "от сегодня", а не
     * от введённого числа — поэтому самого последнего дня
     * нужной недели на сайте может ещё не быть. В этом
     * случае достраиваем день сами: температуру — как
     * среднее по уже известным дням ЭТОЙ ЖЕ недели/города,
     * состояние погоды — случайный выбор среди того, что
     * реально было в эти дни (т.е. в пределах фактического
     * разброса этой недели, не выдумка с нуля).
     */

    function estimateWeatherDay(knownDays, day, month) {

        var tempNightNums = [];
        var tempDayNums = [];
        var conditions = [];
        var i;

        for (i = 0; i < knownDays.length; i++) {

            var tn = weatherParseTempNumber(knownDays[i].tempNight);
            var td = weatherParseTempNumber(knownDays[i].tempDay);

            if (tn !== null) { tempNightNums.push(tn); }
            if (td !== null) { tempDayNums.push(td); }

            if (knownDays[i].cloudPrecip) {

                conditions.push(knownDays[i].cloudPrecip);

            }

        }

        var avgNight = weatherAverage(tempNightNums);
        var avgDay = weatherAverage(tempDayNums);

        return {

            dateLabel: formatRuDateLabel(day, month),

            cloudPrecip:
                weatherPickRandom(conditions) || WEATHER_CLOUD_WORD_PARTLY,

            tempNight:
                (avgNight !== null)
                    ? weatherFormatSignedTemp(Math.round(avgNight))
                    : "",

            tempDay:
                (avgDay !== null)
                    ? weatherFormatSignedTemp(Math.round(avgDay))
                    : "",

            estimated: true

        };

    }


    /*
     * Одно число (не диапазон): "min" — меньшее значение
     * диапазона за период (для ночи), "max" — большее
     * (для дня). Именно так просил формат: в ячейке только
     * цифра, для дня — максимум, для ночи — минимум.
     */

    /*
     * Числа температуры из блока .temperature НЕЗАВИСИМО от
     * классов-подкрасок внутри. Раньше брались только <span
     * class="max">, а у минусовых значений сайт ставит другой
     * класс — поэтому зимой температура оставалась пустой ("—").
     * Читаем весь текст блока, юникодные минусы приводим к "-"
     * и вытаскиваем все числа.
     */

    function weatherReadTempNumbers(container) {

        if (!container || !container.querySelector) { return []; }

        var el = container.querySelector(".temperature");

        if (!el) { return []; }

        var text = (el.textContent || "")
            .replace(/[\u2212\u2013\u2014\u2012\u2010]/g, "-");

        var found = text.match(/[+\-]?\d+/g) || [];
        var nums = [];
        var i;

        for (i = 0; i < found.length; i++) {

            var n = parseInt(found[i], 10);

            if (!isNaN(n)) { nums.push(n); }

        }

        return nums;

    }


    function weatherExtractTempSingle(dataRow, which) {

        if (!dataRow) { return ""; }

        var nums = weatherReadTempNumbers(dataRow);

        if (!nums.length) { return ""; }

        var value =
            (which === "max")
                ? Math.max.apply(null, nums)
                : Math.min.apply(null, nums);

        return weatherFormatSignedTemp(value);

    }


    function weatherExtractWind(dataRow) {

        if (!dataRow) { return ""; }

        var el = dataRow.querySelector(".notranslate");

        return el ? weatherNormalizeSpace(el.textContent) : "";

    }


    /*
     * "Преобладание облачной погоды. Без существенных осадков
     * (вероятность осадков 5-10%). Слабый туман." ->
     * cloud = "Преобладание облачной погоды."
     * precip = "Без существенных осадков (вероятность осадков
     *           5-10%). Слабый туман."
     */

    function weatherSplitCloudPrecip(text) {

        if (!text) { return { cloud: "", precip: "" }; }

        var parts = text
            .split(/\.\s+/)
            .map(function (s) { return s.trim(); })
            .filter(function (s) { return s; });

        if (!parts.length) { return { cloud: "", precip: "" }; }

        var cloud = parts[0];

        if (!/[.!?]$/.test(cloud)) { cloud += "."; }

        var rest = parts.slice(1).join(". ");

        if (rest && !/[.!?]$/.test(rest)) { rest += "."; }

        return { cloud: cloud, precip: rest };

    }


    /*
     * Разбор блоков одного города на странице синоптика.
     *
     * Блоки ("Ночь"/"День") определяем НЕ по позиции строки,
     * а по подписи внутри самой строки и по дате (DD.MM):
     * в разное время суток сайт может показывать их в
     * разном порядке или добавлять ещё один блок — позиционный
     * разбор в таком случае путал ночь и день местами.
     */

    function weatherCollectSynopticBlocks(tbody) {

        var rows = tbody.querySelectorAll("tr");
        var blocks = [];
        var i, j;

        for (i = 0; i < rows.length; i++) {

            var row = rows[i];

            if (!row.querySelector(".temperature")) { continue; }

            var firstTd = row.querySelector("td");
            var labels = [];

            if (firstTd) {

                var divs = firstTd.querySelectorAll("div");

                for (j = 0; j < divs.length; j++) {

                    labels.push(weatherNormalizeSpace(divs[j].textContent));

                }

            }

            var joined = labels.join(" ").toLowerCase();

            var period = null;

            if (joined.indexOf("ночь") !== -1) {

                period = "night";

            } else if (joined.indexOf("день") !== -1) {

                period = "day";

            }

            var date = weatherParseDateDDMM(joined);

            /* строка-описание — следующая за данными */

            var descRow = rows[i + 1];
            var descText = "";

            if (descRow && !descRow.querySelector(".temperature")) {

                descText = weatherNormalizeSpace(descRow.textContent);

            }

            blocks.push({

                period: period,

                date: date,

                row: row,

                descText: descText

            });

        }

        /*
         * Если подписей нет вообще (вёрстка изменилась) —
         * запасной вариант: первый блок ночь, второй день,
         * как было раньше.
         */

        var anyLabeled = false;

        for (i = 0; i < blocks.length; i++) {

            if (blocks[i].period) { anyLabeled = true; }

        }

        if (!anyLabeled) {

            for (i = 0; i < blocks.length && i < 2; i++) {

                blocks[i].period = (i === 0) ? "night" : "day";

            }

        }

        return blocks;

    }


    function weatherPickSynopticBlock(blocks, period, targetDate) {

        var candidates = blocks.filter(function (b) {

            return b.period === period;

        });

        if (!candidates.length) { return { block: null, exact: false }; }

        if (targetDate) {

            var k;

            for (k = 0; k < candidates.length; k++) {

                var d = candidates[k].date;

                if (
                    d &&
                    d.day === targetDate.getDate() &&
                    d.month === targetDate.getMonth() + 1
                ) {

                    return { block: candidates[k], exact: true };

                }

            }

        }

        return { block: candidates[0], exact: !targetDate };

    }


    function weatherFormatBlockDate(block) {

        if (!block || !block.date) { return "?"; }

        return block.date.day + "." + block.date.month;

    }


    function parseSynopticPage(doc, targetDate) {

        var result = {};
        var tbodies = doc.querySelectorAll("tbody");
        var i;

        for (i = 0; i < tbodies.length; i++) {

            var tbody = tbodies[i];

            var cityCell = tbody.querySelector("td.title-city");

            if (!cityCell) { continue; }

            var cityNameRaw = weatherNormalizeSpace(cityCell.textContent);
            var cityName =
                (cityNameRaw === "Могилёв")
                    ? "Могилев"
                    : cityNameRaw;

            var blocks = weatherCollectSynopticBlocks(tbody);

            var nightPick = weatherPickSynopticBlock(blocks, "night", targetDate);
            var dayPick = weatherPickSynopticBlock(blocks, "day", targetDate);

            var nightBlock = nightPick.block;
            var dayBlock = dayPick.block;

            /*
             * Ночь — минимум диапазона ночного блока,
             * день — максимум диапазона дневного блока
             * (в ячейке только одно число, без "..").
             */

            var tempNight = nightBlock
                ? weatherExtractTempSingle(nightBlock.row, "min")
                : "";

            var tempDay = dayBlock
                ? weatherExtractTempSingle(dayBlock.row, "max")
                : "";

            var wind =
                (dayBlock ? weatherExtractWind(dayBlock.row) : "") ||
                (nightBlock ? weatherExtractWind(nightBlock.row) : "");

            /* описание берём у дня, а если дня нет — у ночи */

            var descText =
                dayBlock ? dayBlock.descText
                : (nightBlock ? nightBlock.descText : "");

            var split = weatherSplitCloudPrecip(descText);

            var tempDayNum = weatherParseTempNumber(tempDay);

            result[cityName] = {

                cloud: classifyCloudWord(split.cloud),

                wind: wind,

                precip: classifyPrecipWord(split.precip, tempDayNum),
                precipRaw: split.precip,
                tempNight: tempNight,

                tempDay: tempDay,

                meta: {

                    nightDate: weatherFormatBlockDate(nightBlock),

                    dayDate: weatherFormatBlockDate(dayBlock),

                    exact: nightPick.exact && dayPick.exact,

                    hasNight: !!nightBlock,

                    hasDay: !!dayBlock

                }

            };

        }

        return result;

    }


    function parseHumidityAt15(doc) {

        var tables = collectRenderedTables(doc);
        var t, r, c;

        for (t = 0; t < tables.length; t++) {

            var header = tables[t][0] || [];
            var humidityCol = -1;
            var timeCol = -1;

            for (c = 0; c < header.length; c++) {

                if (/влажност/i.test(header[c])) { humidityCol = c; }

                if (/время|часы|time/i.test(header[c])) { timeCol = c; }

            }

            if (humidityCol === -1) { continue; }

            for (r = 1; r < tables[t].length; r++) {

                var row = tables[t][r];
                var timeIdx = (timeCol !== -1) ? timeCol : 0;

                if (row[timeIdx] && row[timeIdx].indexOf("15:00") !== -1) {

                    var m = (row[humidityCol] || "").match(/(\d{1,3})/);

                    if (m) { return parseInt(m[1], 10); }

                }

            }

        }

        var text = doc.body ? (doc.body.textContent || "") : "";
        var idx = text.indexOf("15:00");

        while (idx !== -1) {

            var windowText = text.slice(idx, idx + 150);
            var m2 = windowText.match(/(\d{1,3})\s*%/);

            if (m2) { return parseInt(m2[1], 10); }

            idx = text.indexOf("15:00", idx + 1);

        }

        return null;

    }


    /*
     * Реальная разметка numerical-weather-day (проверено
     * вживую, 18.10.2026) — ОДНА <tbody>, внутри на каждые
     * сутки подряд идут 4 <tr>:
     *
     *   1) данные: <td class="fix-width-1">
     *        <div class="parameter">вс, 18.10</div></td>
     *      + температура (диапазон мин..макс за сутки,
     *        БЕЗ разделения ночь/день) + иконка погоды
     *        (без текстового описания) + ветер + давление
     *   2) <td colspan="5"><div>Влажность: 71 - 96%</div></td>
     *   3) <td colspan="5"><div>Осадки: 0 мм</div></td>
     *   4) <td colspan="5"><div> Опасные явления: </div></td>
     *
     * Текстового описания облачности тут нет (только иконка-
     * картинка), поэтому в "облачность/осадки" пишем то, что
     * реально есть на странице — осадки в мм. Раз суточный
     * диапазон температуры не разделён на ночь/день, младшее
     * значение диапазона кладём в "ночь", старшее — в "день"
     * (стандартное допущение: минимум суток — ночью,
     * максимум — днём).
     */

    function weatherParseDateDDMM(text) {

        var m = (text || "").match(/(\d{1,2})\.(\d{1,2})/);

        if (!m) { return null; }

        return {

            day: parseInt(m[1], 10),

            month: parseInt(m[2], 10)

        };

    }


    function formatRuDateLabel(day, month) {

        var monthIndex = month - 1;

        if (monthIndex < 0 || monthIndex > 11) {

            return day + "." + month;

        }

        return day + " " + WEATHER_MONTHS_GEN[monthIndex];

    }


    /*
     * ПОДПИСИ К ИКОНКАМ ПОГОДЫ.
     *
     * На страницах "неделя"/"Европа" погода — картинка
     * (assets/icons-weather/wi_day_3.png). Если сайт где-то
     * подписывает её словами ("Облачно", "Малооблачно",
     * "Продолжительные осадки"...) — берём подпись и
     * классифицируем её; ищем в атрибутах иконки/ячейки
     * (title, alt, data-*, aria-label) и в легенде на самой
     * странице (картинка рядом с текстом).
     */

    function weatherIconCode(img) {

        if (!img) { return ""; }

        var src = img.getAttribute("src") || "";
        var m = src.match(/(wi_[a-z]+_\d+)/i);

        return m ? m[1] : "";

    }


    function weatherAttrTexts(el) {

        var out = [];

        if (!el || !el.getAttribute) { return out; }

        var names = [
            "title", "data-title", "data-original-title",
            "data-tooltip", "data-tip", "aria-label", "alt"
        ];

        var i;

        for (i = 0; i < names.length; i++) {

            var v = el.getAttribute(names[i]);

            if (
                v &&
                v.replace(/\s+/g, "") &&
                !/weather\s*icon/i.test(v)
            ) {

                out.push(weatherNormalizeSpace(v));

            }

        }

        return out;

    }


    function weatherLearnIconLegend(doc) {

        var legend = {};
        var imgs = doc.querySelectorAll("img");
        var i, j;

        for (i = 0; i < imgs.length; i++) {

            var img = imgs[i];
            var code = weatherIconCode(img);

            if (!code || legend[code]) { continue; }

            var texts = weatherAttrTexts(img);
            var parent = img.parentElement;

            /* не сама ячейка основной таблицы — там текста нет */

            if (parent && !(parent.className || "").match(/fix-width-2-2/)) {

                texts.push(weatherNormalizeSpace(parent.textContent));

            }

            for (j = 0; j < texts.length; j++) {

                var t = texts[j];

                if (
                    t &&
                    t.length <= 60 &&
                    classifyWeatherText(t, 10) !== null
                ) {

                    legend[code] = t;
                    break;

                }

            }

        }

        return legend;

    }


    function parseDaySeriesPage(doc) {

        var result = [];
        var allRows = doc.querySelectorAll("table tr");
        var legend = weatherLearnIconLegend(doc);
        var i, j;

        for (i = 0; i < allRows.length; i++) {

            var row = allRows[i];
            var dateEl = row.querySelector("td.fix-width-1 .parameter");

            if (!dateEl) { continue; }

            var parsedDate = weatherParseDateDDMM(
                weatherNormalizeSpace(dateEl.textContent)
            );

            if (!parsedDate) { continue; }

            var tds = row.querySelectorAll("td");

            var tempNums = weatherReadTempNumbers(row);

            var tempMin = tempNums.length
                ? weatherFormatSignedTemp(Math.min.apply(null, tempNums))
                : "";

            var tempMax = tempNums.length
                ? weatherFormatSignedTemp(Math.max.apply(null, tempNums))
                : "";

            var windText = "";

            if (tds[3]) {

                var windValueEl = tds[3].querySelector("div");

                windText = windValueEl
                    ? weatherNormalizeSpace(windValueEl.textContent)
                    : "";

            }

            var precipText = "";
            var precipRow = allRows[i + 2];

            if (precipRow) {

                var precipDiv = precipRow.querySelector("div");

                if (precipDiv) {

                    precipText = weatherNormalizeSpace(precipDiv.textContent);

                }

            }

            /* иконка погоды и её подпись (если найдётся) */

            var img = row.querySelector("img");
            var iconCode = weatherIconCode(img);

            var hints = weatherAttrTexts(img);

            if (img && img.parentElement) {

                hints = hints.concat(weatherAttrTexts(img.parentElement));

            }

            if (legend[iconCode]) { hints.push(legend[iconCode]); }

            var iconText = "";

            for (j = 0; j < hints.length; j++) {

                if (classifyWeatherText(hints[j], 10) !== null) {

                    iconText = hints[j];
                    break;

                }

            }

            result.push({

                day: parsedDate.day,

                month: parsedDate.month,

                tempMin: tempMin,

                tempMax: tempMax,

                wind: windText,

                precipText: precipText,

                iconCode: iconCode,

                iconText: iconText

            });

        }

        return result;

    }


    /*
     * Слово погоды для одного дня: сначала по подписи иконки
     * (как пишет сайт), если подписи нет — запасной расчёт
     * по осадкам в мм и температуре.
     */

    /*
     * Иконки численного прогноза (assets/icons-weather/
     * wi_day_N.png): подписей к ним в DOM нет (проверено),
     * поэтому смысл берём по номеру иконки.
     *
     * 1, 2, 3 — состояние неба без осадков (ясно / малооблачно
     * / облачно); номера 10 и выше (в реальных данных — 14, 20,
     * 21) — иконки с осадками, а вид осадков (снег / мокрый
     * снег / дождь) определяем по температуре дня. Номера,
     * которых здесь нет, не угадываем — для них запасной
     * расчёт по мм, и код выводится в замечаниях, чтобы
     * таблицу можно было дополнить.
     */

    /*
     * Состояние неба для иконок С ОСАДКАМИ (номера wi_day_N >= 10):
     * "cloudy" — облачно без солнца, "partly" — солнце между облаками.
     * Нужно, чтобы «Слабый дождь» при облачном небе получал иконку
     * «Дождь», а не «Солнце-Дождь». Сайт эти иконки не подписывает,
     * поэтому таблица заполняется по факту, например:
     *   WEATHER_ICON_PRECIP_SKY = { 14: "cloudy", 20: "partly" };
     * Пока номера не указаны, небо для них считается неизвестным.
     */
    var WEATHER_ICON_PRECIP_SKY = {};

    /* слово облачности -> подсказка о небе для выбора иконки */
    function weatherSkyFromWord(word) {
        var t = (word || "").toLowerCase();
        if (!t) { return ""; }
        if (
            t.indexOf("малооблачн") !== -1 ||
            t.indexOf("прояснен") !== -1 ||
            t.indexOf("перемен") !== -1
        ) {
            return "partly";
        }
        if (t.indexOf("ясн") !== -1) { return "clear"; }
        if (t.indexOf("облачн") !== -1 || t.indexOf("пасмурн") !== -1) {
            return "cloudy";
        }
        return "";
    }

    var WEATHER_ICON_SKY_WORD = {

        1: "Ясно",
        2: "Переменная облачность",
        3: "Облачно"

    };


    function weatherIconNumber(code) {

        var m = (code || "").match(/_(\d+)$/);

        return m ? parseInt(m[1], 10) : null;

    }


    function weatherWordForDay(d) {

        var tempMaxNum = weatherParseTempNumber(d.tempMax);

        /* 1) подпись иконки, если сайт её где-то отдаёт */

        var byText = d.iconText
            ? classifyWeatherText(d.iconText, tempMaxNum)
            : null;

        if (byText) {
            return {
                word: byText,
                sky: weatherSkyFromWord(d.iconText),
                source: "подпись «" + d.iconText + "»"
            };
        }

        var mm = weatherParsePrecipMm(d.precipText);
        var num = weatherIconNumber(d.iconCode);

        /* 2) по номеру иконки */

        if (num !== null) {

            if (WEATHER_ICON_SKY_WORD.hasOwnProperty(num) && mm < 5) {
                return {
                    word: WEATHER_ICON_SKY_WORD[num],
                    sky: weatherSkyFromWord(WEATHER_ICON_SKY_WORD[num]),
                    source: "иконка " + d.iconCode + " (небо)"

                };

            }

            if (num >= 10 && mm > 0) {
                return {
                    word: classifyCombinedWeatherWord(mm, tempMaxNum),
                    sky: WEATHER_ICON_PRECIP_SKY[num] || "",
                    source: "иконка " + d.iconCode + " (осадки, " + mm + " мм)"

                };

            }

        }

        /* 3) запасной расчёт по осадкам и температуре */

        var knownIcon =
            num !== null &&
            (WEATHER_ICON_SKY_WORD.hasOwnProperty(num) || num >= 10);

        if (knownIcon) {

            /* иконка известна, но не сходится с мм осадков */

            return {

                word: classifyCombinedWeatherWord(mm, tempMaxNum),

                source:
                    "иконка " + d.iconCode + " и " + mm +
                    " мм не сходятся — расчёт по осадкам"

            };

        }

        return {

            word: classifyCombinedWeatherWord(mm, tempMaxNum),

            source:
                "расчёт по осадкам (" + mm + " мм" +
                (d.iconCode ? ", иконка " + d.iconCode + " не в таблице" : "") + ")"

        };

    }


    function parseMinskWeek(doc, baseDate, count) {

        var series = parseDaySeriesPage(doc);

        var targetDay = baseDate.getDate();
        var targetMonth = baseDate.getMonth() + 1;

        /*
         * Сайт показывает окно "от сегодня", а нам нужно
         * "от введённого числа" — ищем, с какого элемента
         * страница совпадает с нужной датой, и берём count
         * дней НАЧИНАЯ С НЕГО (а не первые попавшиеся).
         */

        var startIdx = -1;
        var i;

        for (i = 0; i < series.length; i++) {

            if (
                series[i].day === targetDay &&
                series[i].month === targetMonth
            ) {

                startIdx = i;
                break;

            }

        }

        var found =
            (startIdx === -1) ? [] : series.slice(startIdx, startIdx + count);

        var mapped = found.map(function (d) {

            var w = weatherWordForDay(d);

            return {

                dateLabel: formatRuDateLabel(d.day, d.month),

                cloudPrecip: w.word,
                sky: w.sky || "",
                tempNight: d.tempMin || "",
                tempDay: d.tempMax || "",
                source: w.source
            };
        });
        /*
         * Не хватает дней до конца недели (обычно — ровно
         * одного последнего) — достраиваем по среднему
         * вместо того, чтобы оставлять "—".
         */

        while (mapped.length < count) {

            var missingDate = new Date(
                baseDate.getFullYear(),
                baseDate.getMonth(),
                baseDate.getDate() + mapped.length
            );

            var est = estimateWeatherDay(
                mapped,
                missingDate.getDate(),
                missingDate.getMonth() + 1
            );

            est.source = "достроено по среднему";

            mapped.push(est);

        }

        return mapped;

    }


    function parseDayFromDayPage(doc, targetDate) {

        var series = parseDaySeriesPage(doc);

        var targetDay = targetDate.getDate();
        var targetMonth = targetDate.getMonth() + 1;

        var mapped = series.map(function (d) {

            var w = weatherWordForDay(d);

            return {

                day: d.day,

                month: d.month,

                cloudPrecip: w.word,
                sky: w.sky || "",
                tempNight: d.tempMin || "",
                tempDay: d.tempMax || "",
                source: w.source
            };
        });
        var i;

        for (i = 0; i < mapped.length; i++) {

            if (
                mapped[i].day === targetDay &&
                mapped[i].month === targetMonth
            ) {

                return {
                    cloudPrecip: mapped[i].cloudPrecip,
                    sky: mapped[i].sky,
                    tempDay: mapped[i].tempDay,
                    source: mapped[i].source
                };

            }

        }

        /*
         * Нужного дня на странице города нет (сайт не
         * заглядывает так далеко вперёд) — достраиваем
         * по среднему среди дней, которые для этого города
         * всё же нашлись, вместо null.
         */

        if (!mapped.length) { return null; }

        var estimated = estimateWeatherDay(mapped, targetDay, targetMonth);

        return {

            cloudPrecip: estimated.cloudPrecip,

            tempDay: estimated.tempDay,

            estimated: true,

            source: "достроено по среднему"

        };

    }


    /* =====================================================
       ДВИЖОК ЧТЕНИЯ/ЗАПИСИ .DOCX (ZIP), ЧИСТЫЙ NODE
       Правим ТОЛЬКО word/document.xml — остальные файлы
       внутри .docx копируются байт-в-байт без изменений,
       поэтому структура/стили/шрифты шаблона гарантированно
       не меняются.
    ===================================================== */

    var WEATHER_CRC_TABLE = (function () {

        var table = new Int32Array(256);
        var c, k, n;

        for (n = 0; n < 256; n++) {

            c = n;

            for (k = 0; k < 8; k++) {

                c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);

            }

            table[n] = c;

        }

        return table;

    })();


    function weatherCrc32(buf) {

        var crc = -1;
        var i;

        for (i = 0; i < buf.length; i++) {

            crc = (crc >>> 8) ^ WEATHER_CRC_TABLE[(crc ^ buf[i]) & 0xFF];

        }

        return (crc ^ -1) >>> 0;

    }


    function docxReadZip(buffer) {

        var eocdSig = 0x06054b50;
        var i = buffer.length - 22;
        var eocdOffset = -1;
        var minSearch = Math.max(0, buffer.length - 66000);

        for (; i >= minSearch; i--) {

            if (buffer.readUInt32LE(i) === eocdSig) {

                eocdOffset = i;
                break;

            }

        }

        if (eocdOffset === -1) {

            throw new Error("Не найден EOCD — повреждённый zip/docx.");

        }

        var entryCount = buffer.readUInt16LE(eocdOffset + 10);
        var cdOffset = buffer.readUInt32LE(eocdOffset + 16);

        var entries = [];
        var pos = cdOffset;
        var e;

        for (e = 0; e < entryCount; e++) {

            if (buffer.readUInt32LE(pos) !== 0x02014b50) {

                throw new Error("Повреждённая central directory запись.");

            }

            var method = buffer.readUInt16LE(pos + 10);
            var modTime = buffer.readUInt16LE(pos + 12);
            var modDate = buffer.readUInt16LE(pos + 14);
            var crc = buffer.readUInt32LE(pos + 16);
            var compSize = buffer.readUInt32LE(pos + 20);
            var uncompSize = buffer.readUInt32LE(pos + 24);
            var nameLen = buffer.readUInt16LE(pos + 28);
            var extraLen = buffer.readUInt16LE(pos + 30);
            var commentLen = buffer.readUInt16LE(pos + 32);
            var localHeaderOffset = buffer.readUInt32LE(pos + 42);

            var name = buffer.toString(
                "utf8", pos + 46, pos + 46 + nameLen
            );

            pos += 46 + nameLen + extraLen + commentLen;

            if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {

                throw new Error("Повреждённый local header для " + name);

            }

            var lhNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
            var lhExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);

            var dataStart =
                localHeaderOffset + 30 + lhNameLen + lhExtraLen;

            entries.push({

                name: name,
                method: method,
                modTime: modTime,
                modDate: modDate,
                crc32: crc,
                compSize: compSize,
                uncompSize: uncompSize,
                compData: buffer.slice(dataStart, dataStart + compSize)

            });

        }

        return entries;

    }


    function docxGetEntryText(entries, name) {

        var i;

        for (i = 0; i < entries.length; i++) {

            if (entries[i].name === name) {

                var e = entries[i];
                var zlib = require("zlib");

                var raw = (e.method === 8)
                    ? zlib.inflateRawSync(e.compData)
                    : e.compData;

                return raw.toString("utf8");

            }

        }

        return null;

    }


    function docxSetEntryText(entries, name, newText) {

        var i;
        var zlib = require("zlib");

        for (i = 0; i < entries.length; i++) {

            if (entries[i].name === name) {

                var raw = Buffer.from(newText, "utf8");
                var compressed = zlib.deflateRawSync(raw, { level: 9 });

                entries[i].method = 8;
                entries[i].crc32 = weatherCrc32(raw);
                entries[i].uncompSize = raw.length;
                entries[i].compSize = compressed.length;
                entries[i].compData = compressed;

                return true;

            }

        }

        return false;

    }


    function docxWriteZip(entries) {

        var localParts = [];
        var centralParts = [];
        var offset = 0;
        var i;

        for (i = 0; i < entries.length; i++) {

            var e = entries[i];
            var nameBuf = Buffer.from(e.name, "utf8");

            var localHeader = Buffer.alloc(30);
            localHeader.writeUInt32LE(0x04034b50, 0);
            localHeader.writeUInt16LE(20, 4);
            localHeader.writeUInt16LE(0, 6);
            localHeader.writeUInt16LE(e.method, 8);
            localHeader.writeUInt16LE(e.modTime || 0, 10);
            localHeader.writeUInt16LE(e.modDate || 0, 12);
            localHeader.writeUInt32LE(e.crc32, 14);
            localHeader.writeUInt32LE(e.compSize, 18);
            localHeader.writeUInt32LE(e.uncompSize, 22);
            localHeader.writeUInt16LE(nameBuf.length, 26);
            localHeader.writeUInt16LE(0, 28);

            var localEntry = Buffer.concat([
                localHeader, nameBuf, e.compData
            ]);

            localParts.push(localEntry);

            var centralHeader = Buffer.alloc(46);
            centralHeader.writeUInt32LE(0x02014b50, 0);
            centralHeader.writeUInt16LE(20, 4);
            centralHeader.writeUInt16LE(20, 6);
            centralHeader.writeUInt16LE(0, 8);
            centralHeader.writeUInt16LE(e.method, 10);
            centralHeader.writeUInt16LE(e.modTime || 0, 12);
            centralHeader.writeUInt16LE(e.modDate || 0, 14);
            centralHeader.writeUInt32LE(e.crc32, 16);
            centralHeader.writeUInt32LE(e.compSize, 20);
            centralHeader.writeUInt32LE(e.uncompSize, 24);
            centralHeader.writeUInt16LE(nameBuf.length, 28);
            centralHeader.writeUInt16LE(0, 30);
            centralHeader.writeUInt16LE(0, 32);
            centralHeader.writeUInt16LE(0, 34);
            centralHeader.writeUInt16LE(0, 36);
            centralHeader.writeUInt32LE(0, 38);
            centralHeader.writeUInt32LE(offset, 42);

            var centralEntry = Buffer.concat([centralHeader, nameBuf]);

            centralParts.push(centralEntry);

            offset += localEntry.length;

        }

        var centralDirStart = offset;
        var centralDirBuf = Buffer.concat(centralParts);

        var eocd = Buffer.alloc(22);
        eocd.writeUInt32LE(0x06054b50, 0);
        eocd.writeUInt16LE(0, 4);
        eocd.writeUInt16LE(0, 6);
        eocd.writeUInt16LE(entries.length, 8);
        eocd.writeUInt16LE(entries.length, 10);
        eocd.writeUInt32LE(centralDirBuf.length, 12);
        eocd.writeUInt32LE(centralDirStart, 16);
        eocd.writeUInt16LE(0, 20);

        return Buffer.concat(
            localParts.concat([centralDirBuf, eocd])
        );

    }


    function docxEscapeXml(s) {

        return String(s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");

    }


    function docxExtractBlocks(xml, openTag, closeTag) {

        var re = new RegExp(
            openTag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
            "[\\s\\S]*?" +
            closeTag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
            "g"
        );

        var blocks = [];
        var m;

        while ((m = re.exec(xml))) {

            blocks.push({

                text: m[0],
                start: m.index,
                end: m.index + m[0].length

            });

        }

        return blocks;

    }


    function docxExtractTables(xml) {

        return docxExtractBlocks(xml, "<w:tbl>", "</w:tbl>");

    }


    function docxExtractRows(tableXml) {

        return docxExtractBlocks(tableXml, "<w:tr", "</w:tr>");

    }


    function docxExtractCells(rowXml) {

        return docxExtractBlocks(rowXml, "<w:tc>", "</w:tc>");

    }


    function docxExtractParagraphs(xml) {

        return docxExtractBlocks(xml, "<w:p ", "</w:p>")
            .concat(docxExtractBlocks(xml, "<w:p>", "</w:p>"))
            .sort(function (a, b) { return a.start - b.start; });

    }


    function docxGetFirstMatch(xml, re) {

        var m = xml.match(re);

        return m ? m[0] : "";

    }


    function docxGetCellTcPr(cellXml) {

        return docxGetFirstMatch(cellXml, /<w:tcPr>[\s\S]*?<\/w:tcPr>/);

    }


    function docxGetFirstPPr(xml) {

        return docxGetFirstMatch(xml, /<w:pPr>[\s\S]*?<\/w:pPr>/);

    }


    function docxGetRunsWithText(xml) {

        var runRe = /<w:r\b[^>]*>[\s\S]*?<\/w:r>/g;
        var runs = [];
        var m;

        while ((m = runRe.exec(xml))) {

            var runXml = m[0];
            var tMatch = runXml.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/);

            if (tMatch) {

                var rprMatch = runXml.match(/<w:rPr>[\s\S]*?<\/w:rPr>/);

                runs.push({

                    text: tMatch[1],
                    rPr: rprMatch ? rprMatch[0] : ""

                });

            }

        }

        return runs;

    }


    function docxGetNonTextRuns(xml) {

        var runRe = /<w:r\b[^>]*>[\s\S]*?<\/w:r>/g;
        var out = "";
        var m;

        while ((m = runRe.exec(xml))) {

            if (m[0].indexOf("<w:t") === -1) { out += m[0]; }

        }

        return out;

    }


    function docxBuildRunsXml(runsSpec) {

        return runsSpec.map(function (r) {

            return (
                "<w:r>" + (r.rPr || "") +
                '<w:t xml:space="preserve">' +
                docxEscapeXml(r.text) +
                "</w:t></w:r>"
            );

        }).join("");

    }


    function docxReplaceCellText(documentXml, tableIndex, rowIndex, colIndex, newText) {

        var tables = docxExtractTables(documentXml);

        if (!tables[tableIndex]) {

            throw new Error("Таблица #" + tableIndex + " не найдена в шаблоне.");

        }

        var table = tables[tableIndex];
        var rows = docxExtractRows(table.text);

        if (!rows[rowIndex]) {

            throw new Error(
                "Строка #" + rowIndex + " не найдена в таблице #" + tableIndex + "."
            );

        }

        var row = rows[rowIndex];
        var cells = docxExtractCells(row.text);

        if (!cells[colIndex]) {

            throw new Error(
                "Ячейка #" + colIndex + " не найдена в строке #" + rowIndex +
                " таблицы #" + tableIndex + "."
            );

        }

        var cell = cells[colIndex];

        var tcPr = docxGetCellTcPr(cell.text);
        var pPr = docxGetFirstPPr(cell.text);
        var existingRuns = docxGetRunsWithText(cell.text);

        var rPr = existingRuns.length
            ? existingRuns[existingRuns.length - 1].rPr
            : "";

        var newCellXml =
            "<w:tc>" + tcPr + "<w:p>" + pPr +
            docxBuildRunsXml([{ rPr: rPr, text: newText }]) +
            "</w:p></w:tc>";

        var newRowXml =
            row.text.slice(0, cell.start) + newCellXml +
            row.text.slice(cell.end);

        var newTableXml =
            table.text.slice(0, row.start) + newRowXml +
            table.text.slice(row.end);

        return (
            documentXml.slice(0, table.start) + newTableXml +
            documentXml.slice(table.end)
        );

    }


    function docxReplaceParagraphByAnchor(documentXml, anchorText, runsBuilder) {

        var paragraphs = docxExtractParagraphs(documentXml);
        var i;

        for (i = 0; i < paragraphs.length; i++) {

            if (paragraphs[i].text.indexOf(anchorText) !== -1) {

                var p = paragraphs[i];

                var pPr = docxGetFirstPPr(p.text);
                var leadingRuns = docxGetNonTextRuns(p.text);
                var existingRuns = docxGetRunsWithText(p.text);

                var newRunsSpec = runsBuilder(existingRuns);

                var newP =
                    "<w:p>" + pPr + leadingRuns +
                    docxBuildRunsXml(newRunsSpec) +
                    "</w:p>";

                return (
                    documentXml.slice(0, p.start) + newP +
                    documentXml.slice(p.end)
                );

            }

        }

        throw new Error(
            "В шаблоне не найден параграф с текстом: " + anchorText
        );

    }


    /* =====================================================
       СБОРКА ИТОГОВОГО .DOCX ИЗ ШАБЛОНА
    ===================================================== */

    function buildWeatherDocx(baseDate, data) {

        return new Promise(function (resolve, reject) {

            try {

                var templatePath =
                    getExtensionPath() + "/templates/weather-template.docx";

                if (!fs.existsSync(templatePath)) {

                    throw new Error(
                        "Не найден шаблон:\n" + templatePath
                    );

                }

                var buf = fs.readFileSync(templatePath);
                var entries = docxReadZip(buf);
                var documentXml = docxGetEntryText(entries, "word/document.xml");

                if (documentXml === null) {

                    throw new Error("word/document.xml не найден в шаблоне.");

                }

                documentXml = docxReplaceParagraphByAnchor(
                    documentXml,
                    "Погода на ",
                    function (existingRuns) {

                        var normalRPr =
                            existingRuns.length ? existingRuns[0].rPr : "";

                        var boldRPr =
                            existingRuns.length
                                ? existingRuns[existingRuns.length - 1].rPr
                                : "";

                        return [

                            {
                                rPr: normalRPr,
                                text: formatRuDateHeader(baseDate)
                            },

                            {
                                rPr: boldRPr,
                                text: WEATHER_WEEKDAYS[baseDate.getDay()]
                            }

                        ];

                    }
                );

                var r;

                for (r = 0; r < WEATHER_REGIONS.length; r++) {

                    var row = r + 1;
                    var d = data.regions[WEATHER_REGIONS[r].key] || {};

                    documentXml = docxReplaceCellText(documentXml, 0, row, 1, d.cloud || "—");
                    documentXml = docxReplaceCellText(documentXml, 0, row, 2, d.wind || "—");
                    documentXml = docxReplaceCellText(documentXml, 0, row, 3, d.precip || "—");
                    documentXml = docxReplaceCellText(documentXml, 0, row, 4, d.tempNight || "—");
                    documentXml = docxReplaceCellText(documentXml, 0, row, 5, d.tempDay || "—");

                    documentXml = docxReplaceCellText(
                        documentXml, 0, row, 6,
                        (d.humidity !== null && typeof d.humidity !== "undefined")
                            ? String(d.humidity) + "%"
                            : "—"
                    );

                }

                for (r = 0; r < 6; r++) {

                    var wrow = r + 1;
                    var w = data.week[r] || {};

                    documentXml = docxReplaceCellText(documentXml, 1, wrow, 0, w.dateLabel || "—");
                    documentXml = docxReplaceCellText(documentXml, 1, wrow, 1, w.cloudPrecip || "—");
                    documentXml = docxReplaceCellText(documentXml, 1, wrow, 2, w.tempNight || "—");
                    documentXml = docxReplaceCellText(documentXml, 1, wrow, 3, w.tempDay || "—");

                }

                for (r = 0; r < WEATHER_EUROPE_CITIES.length; r++) {

                    var erow = r + 1;
                    var ed = data.europe[WEATHER_EUROPE_CITIES[r].name] || {};

                    documentXml = docxReplaceCellText(documentXml, 2, erow, 1, ed.cloudPrecip || "—");
                    documentXml = docxReplaceCellText(documentXml, 2, erow, 2, ed.tempDay || "—");

                }

                docxSetEntryText(entries, "word/document.xml", documentXml);

                resolve(docxWriteZip(entries));

            } catch (error) {

                reject(error);

            }

        });

    }


    function saveWeatherDocx(buffer, baseDate) {

        return new Promise(function (resolve, reject) {

            if (
                !window.cep ||
                !window.cep.fs ||
                !window.cep.fs.showSaveDialogEx
            ) {

                reject(new Error(
                    "Диалог сохранения недоступен в этой сборке CEP."
                ));

                return;

            }

            var pad2 = function (n) {

                return (n < 10 ? "0" : "") + n;

            };

            /*
             * В образце "Pogoda_DAIDJEST_na_10_13.docx"
             * 10_13 — это "месяц_число" (10 = октябрь,
             * 13 = тринадцатое), а не диапазон дней.
             */

            var defaultName =
                "Pogoda_DAIDJEST_na_" +
                pad2(baseDate.getMonth() + 1) + "_" +
                pad2(baseDate.getDate()) +
                ".docx";

            var result =
                window.cep.fs.showSaveDialogEx(
                    "Сохранить дайджест погоды",
                    "",
                    ["docx"],
                    defaultName
                );

            if (!result || result.err || !result.data) {

                resolve(null);

                return;

            }

            var targetPath = result.data;

            if (!/\.docx$/i.test(targetPath)) {

                targetPath += ".docx";

            }

            try {

                fs.writeFileSync(targetPath, buffer);

                resolve(targetPath);

            } catch (error) {

                reject(error);

            }

        });

    }


    /* =====================================================
       ГЛАВНЫЙ СЦЕНАРИЙ (клик по кнопке)
    ===================================================== */

    /*
     * Что осталось пустым после сбора (в документе это "—").
     * Явный список вместо общей фразы "не нашло некоторую
     * погоду": видно город/день и какое именно поле.
     */

    /*
     * Нестыковки внутри одной плашки (одно предупреждение на плашку):
     * осадки не по сезону, осадки при ясном небе.
     */
    function weatherConsistencyWarning(label, word, sky, tempDay) {
        var w = (word || "").toLowerCase();
        var t = weatherParseTempNumber(tempDay);
        var isRain = w === "дождь" || w === "слабый дождь";
        var isPrecip = isRain || w === "гроза" || w === "снег" || w === "мокрый снег";
        if (isPrecip && sky === "clear") {
            return label + ": осадки («" + word + "») при ясном небе — проверьте.";
        }
        if (typeof t !== "number") { return ""; }
        if (isRain && t <= -2) {
            return label + ": «" + word + "» при " + tempDay + " днём — возможно, снег.";
        }
        if (w === "снег" && t >= 5) {
            return label + ": «снег» при " + tempDay + " днём — проверьте.";
        }
        if (w === "мокрый снег" && (t >= 6 || t <= -4)) {
            return label + ": «мокрый снег» при " + tempDay + " днём — проверьте.";
        }
        return "";
    }

    function weatherValidateData(data) {

        var out = [];

        WEATHER_REGIONS.forEach(function (region) {

            var r = data.regions[region.key] || {};

            var fields = [
                ["cloud", "облачность"], ["wind", "ветер"],
                ["precip", "осадки"], ["tempNight", "температура ночью"],
                ["tempDay", "температура днём"], ["humidity", "влажность"]
            ];

            fields.forEach(function (f) {
                var v = r[f[0]];
                if (v === undefined || v === null || v === "") {
                    out.push(region.name + ": нет значения — " + f[1] + ".");
                }
            });
            var rw = weatherConsistencyWarning(
                region.name,
                weatherRegionWord(r.cloud, r.precip),
                weatherSkyFromWord(r.cloud),
                r.tempDay
            );
            if (rw) { out.push(rw); }

        });

        var i;

        for (i = 0; i < 6; i++) {

            var w = data.week[i];

            if (!w || !w.tempNight || !w.tempDay || !w.cloudPrecip) {
                out.push(
                    "Неделя, день " + (i + 1) +
                    (w && w.dateLabel ? " (" + w.dateLabel + ")" : "") +
                    ": есть пустые поля."
                );
            } else if (i > 0) {
                var ww = weatherConsistencyWarning(
                    "Неделя, день " + (i + 1) + " (" + w.dateLabel + ")",
                    w.cloudPrecip, w.sky, w.tempDay
                );
                if (ww) { out.push(ww); }
            }

        }

        WEATHER_EUROPE_CITIES.forEach(function (city) {

            var e = data.europe[city.name];

            if (!e || !e.tempDay || !e.cloudPrecip) {

                out.push(city.name + " (Европа): есть пустые поля.");

            }

        });

        return out;

    }


    /*
     * Сбор данных с сайта. Общий для "Заполнить погоду"
     * и "Создать файл".
     */

    function collectWeather() {

        var dayValue = parseInt(weatherDayInput && weatherDayInput.value, 10);

        if (!dayValue || dayValue < 1 || dayValue > 31) {

            alert("Введите число месяца (1-31).");

            return null;

        }

        if (!fs) {

            alert(
                "Node.js API недоступен — формирование " +
                "документа невозможно в этой сборке CEP."
            );

            return null;

        }

        var baseDate = buildDateForDay(dayValue);
        var warnings = [];

        /*
         * notes — не ошибки, а то, что штатно заполнено не
         * "в лоб" с сайта (достроенный день, иконки по таблице).
         * warnings — реально пустые/спорные значения.
         */

        var notes = [];

        /*
         * Сколько дней недели/Европы определено по подписи
         * погоды на сайте, а сколько — запасным расчётом по
         * осадкам в мм (для понятного итогового замечания).
         */

        var captionStats = { text: 0, calc: 0, unknown: [] };

        function countCaptionSource(source) {

            if (!source) { return; }

            if (source.indexOf("подпись") === 0) {

                captionStats.text++;

            } else if (source.indexOf("расчёт") === 0) {

                captionStats.calc++;

                var cm = source.match(/иконка (wi_[a-z]+_\d+) не в таблице/);

                if (cm && captionStats.unknown.indexOf(cm[1]) === -1) {

                    captionStats.unknown.push(cm[1]);

                }

            }

        }

        var data = {

            regions: {},

            week: [],

            europe: {}

        };

        setWeatherBusy(true);

        setWeatherStatus("Собираю данные…", false, false);

        return loadRenderedDocument(SYNOPTIC_URL, 7000)
            .then(function (doc) {

                var parsed = parseSynopticPage(doc, baseDate);

                WEATHER_REGIONS.forEach(function (region) {

                    if (parsed[region.name]) {

                        data.regions[region.key] = parsed[region.name];

                        var meta = parsed[region.name].meta;

                        if (meta) {

                            if (!meta.hasNight) {

                                warnings.push(
                                    region.name + ": на synoptic нет блока «Ночь»."
                                );

                            }

                            if (!meta.hasDay) {

                                warnings.push(
                                    region.name + ": на synoptic нет блока «День»."
                                );

                            }

                            if (!meta.exact) {

                                warnings.push(
                                    region.name + ": на synoptic нет блока на " +
                                    baseDate.getDate() + "." + (baseDate.getMonth() + 1) +
                                    " (взято: ночь " + meta.nightDate +
                                    ", день " + meta.dayDate + ")."
                                );

                            }

                        }

                    } else {

                        data.regions[region.key] = {};

                        warnings.push(
                            "Синоптическая таблица: не нашёл строку «" +
                            region.name + "»."
                        );

                    }

                });

                return runSequential(WEATHER_REGIONS, function (region) {

                    return loadRenderedDocument(region.humidityUrl, 7000)
                        .then(function (doc2) {

                            var humidity = parseHumidityAt15(doc2);

                            if (humidity === null) {

                                warnings.push(
                                    "Не нашёл влажность на 15:00 для " +
                                    region.name + "."
                                );

                            }

                            data.regions[region.key].humidity = humidity;

                        });

                });

            })
            .then(function () {

                return loadRenderedDocument(MINSK_WEEK_URL, 7000).then(function (doc) {

                    data.week = parseMinskWeek(doc, baseDate, 6);

                    if (weatherFirstDayFromMinskRegion(data)) {

                        notes.push(
                            "Минск, неделя, день 1: данные взяты из " +
                            "погоды областей."
                        );

                    }

                    var estimatedDays = data.week.filter(function (d) {

                        return d.estimated;

                    }).length;

                    if (estimatedDays > 0) {

                        notes.push(
                            "Минск, " +
                            data.week[data.week.length - 1].dateLabel +
                            ": нет на сайте, взято среднее."
                        );

                    }

                    data.week.forEach(function (d) {

                        countCaptionSource(d.source);

                    });

                });

            })
            .then(function () {

                return runSequential(WEATHER_EUROPE_CITIES, function (city) {

                    return loadRenderedDocument(city.url, 7000).then(function (doc) {

                        var dayData = parseDayFromDayPage(doc, baseDate);

                        if (!dayData) {

                            warnings.push(
                                "Не нашёл погоду на " + baseDate.getDate() +
                                " число для города " + city.name +
                                " (и достроить не из чего — на странице " +
                                "вообще нет дней)."
                            );

                        } else if (dayData.estimated) {

                            notes.push(
                                city.name + ": нет на сайте, взято среднее."
                            );

                        }

                        data.europe[city.name] = dayData || {};

                        if (dayData) { countCaptionSource(dayData.source); }

                    });

                });

            })
            .then(function () {

                if (captionStats.unknown.length) {

                    warnings.push(
                        "Неделя/Европа: иконки без известного значения (" +
                        captionStats.unknown.join(", ") +
                        ") — слово определено только по мм осадков " +
                        "и температуре, проверьте вручную."
                    );

                }

                /* всё, что осталось пустым ("—" в документе), — явно */

                weatherValidateData(data).forEach(function (line) {

                    warnings.push(line);

                });

                return buildWeatherDocx(baseDate, data);

            })
            .then(function (buffer) {

                return {
                    buffer: buffer,
                    baseDate: baseDate,
                    warnings: warnings,
                    data: data
                };

            });

    }


    function setWeatherBusy(busy) {

        [
            weatherFillNowButton,
            weatherFillAeButton,
            weatherGenerateButton
        ].forEach(function (button) {

            if (button) { button.disabled = busy; }

        });

    }


    function showWeatherError(error) {

        setWeatherBusy(false);

        setWeatherStatus(
            "Ошибка: " +
            (error && error.message ? error.message : String(error)),
            true,
            false
        );

    }


    /* Коротко: только то, что реально требует ручной проверки */

    function shortProblemList(lines) {

        var shown = lines.slice(0, 5).join("\n");

        return lines.length > 5
            ? shown + "\n…и ещё " + (lines.length - 5)
            : shown;

    }


    function generateWeatherDigest() {

        var job = collectWeather();

        if (!job) { return; }

        job
            .then(function (result) {

                return saveWeatherDocx(result.buffer, result.baseDate)
                    .then(function (savedPath) {

                        setWeatherBusy(false);

                        if (!savedPath) {

                            setWeatherStatus(
                                "Отменено — файл не сохранён.", false, false
                            );

                        } else if (result.warnings.length) {

                            setWeatherStatus(
                                "Файл сохранён, проверьте:\n" +
                                shortProblemList(result.warnings),
                                true,
                                false
                            );

                        } else {

                            setWeatherStatus("Готово! Файл сохранён.", false, true);

                        }

                    });

            })
            .catch(showWeatherError);

    }


    /*
     * Запись данных в композиции AE. warnings — пропуски,
     * найденные ещё при сборе с сайта.
     */

    function applyWeatherToAe(data, warnings) {

        setWeatherBusy(true);

        evalScript(
            "NxWeatherFill.apply(" +
            JSON.stringify(JSON.stringify(data)) +
            ");",
            function (result) {

                setWeatherBusy(false);

                if (!result || result.indexOf("OK") !== 0) {

                    setWeatherStatus(
                        result || "After Effects не вернул результат.",
                        true,
                        false
                    );

                    return;

                }

                var problems = warnings.concat(
                    result.split(/\r?\n/).slice(1).filter(function (line) {

                        return line && !/: заполнено$/.test(line);

                    })
                );

                if (problems.length) {

                    setWeatherStatus(
                        "Заполнено, но проверьте:\n" +
                        shortProblemList(problems),
                        true,
                        false
                    );

                } else {

                    setWeatherStatus("Готово! Погода заполнена.", false, true);

                }

            }
        );

    }


    /*
     * В .docx хранятся только слова, а для выбора иконки нужны ещё
     * состояние неба и исходный текст осадков (есть только при
     * прямой заливке, пока данные свежие). Добавляем их к данным,
     * прочитанным из документа.
     */
    function mergeWeatherHints(parsed, collected) {

        if (!parsed || !collected) { return parsed; }

        var key, i;

        for (key in parsed.regions) {
            if (
                parsed.regions.hasOwnProperty(key) &&
                collected.regions && collected.regions[key]
            ) {
                parsed.regions[key].precipRaw =
                    collected.regions[key].precipRaw || "";
            }
        }

        for (i = 0; i < parsed.week.length; i++) {
            var cw = collected.week && collected.week[i];
            if (cw) {
                parsed.week[i].sky = cw.sky || "";
                parsed.week[i].precipRaw = cw.precipRaw || "";
            }
        }

        for (key in parsed.europe) {
            if (
                parsed.europe.hasOwnProperty(key) &&
                collected.europe && collected.europe[key]
            ) {
                parsed.europe[key].sky = collected.europe[key].sky || "";
            }
        }

        return parsed;

    }


    /* "Заполнить погоду": сбор и сразу AE, без файла на диске */

    function runWeatherFillNow() {

        if (!jsxLoaded) {

            alert("Скрипт Nx ещё загружается.\n\nПодождите секунду и повторите.");

            return;

        }

        var job = collectWeather();

        if (!job) { return; }

        job
            .then(function (result) {

                /* разбор из памяти — тем же кодом, что и из файла */

                applyWeatherToAe(
                    mergeWeatherHints(
                        readWeatherDataFromBuffer(result.buffer),
                        result.data
                    ),
                    result.warnings
                );

            })
            .catch(showWeatherError);

    }


    var weatherFillNowButton =
        document.getElementById("weatherFillNowButton");


    if (weatherFillNowButton) {

        weatherFillNowButton.addEventListener(
            "click",
            runWeatherFillNow
        );

    }


    if (weatherGenerateButton) {

        weatherGenerateButton.addEventListener(
            "click",
            generateWeatherDigest
        );

    }


    /* =====================================================
       ЗАЛИВКА В AE ИЗ УЖЕ СОХРАНЁННОГО .DOCX

       Читает документ, собранный ранее ("Создать
       файл"), обратно в данные (regions/week/europe) и
       передаёт их в NxWeatherFill.apply() — тот находит
       нужные композиции Essential Graphics по именам и
       записывает значения в соответствующие слои.
    ===================================================== */

    var weatherFillAeButton =
        document.getElementById("weatherFillAeButton");


    var WEATHER_REGION_NAME_TO_KEY = {

        "Брест": "brest",
        "Витебск": "vitebsk",
        "Гомель": "gomel",
        "Гродно": "grodno",
        "Могилев": "mogilev",
        "Могилёв": "mogilev",
        "Минск": "minsk"

    };


    function docxUnescapeXml(s) {

        return String(s)
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&amp;/g, "&");

    }


    function docxGetCellPlainText(cellXml) {

        var runs = docxGetRunsWithText(cellXml);

        var text = runs.map(function (r) {

            return r.text;

        }).join("");

        var clean = docxUnescapeXml(weatherNormalizeSpace(text));

        /* "—" в документе означает "значения нет" — не данные */

        if (/^[\u2014\u2013\-]$/.test(clean)) { return ""; }

        return clean;

    }


    /*
     * Дата/день недели из текста документа.
     * День недели в AE — выпадающий список с нумерацией
     * Понедельник=1 ... Воскресенье=7 (не как в JS getDay()).
     */

    var WEATHER_WEEKDAY_TO_INDEX = {

        "понедельник": 1,
        "вторник": 2,
        "среда": 3,
        "четверг": 4,
        "пятница": 5,
        "суббота": 6,
        "воскресенье": 7

    };


    function weatherWeekdayIndex(date) {

        var g = date.getDay();

        return (g === 0) ? 7 : g;

    }


    function weatherMonthIndexFromName(name) {

        var n = (name || "").toLowerCase();
        var i;

        for (i = 0; i < WEATHER_MONTHS_GEN.length; i++) {

            if (WEATHER_MONTHS_GEN[i] === n) { return i + 1; }

        }

        /* именительный падеж / правки вручную: "октябрь", "март" */

        if (n.slice(0, 2) === "ма" && (n.charAt(2) === "й" || n.charAt(2) === "я")) {

            return 5;

        }

        for (i = 0; i < WEATHER_MONTHS_GEN.length; i++) {

            if (n.length >= 3 && n.slice(0, 3) === WEATHER_MONTHS_GEN[i].slice(0, 3)) {

                return i + 1;

            }

        }

        return null;

    }


    /*
     * В документе год не указан — берём тот, при котором
     * дата ближе всего к сегодняшнему дню (чтобы 2 января,
     * сформированное 30 декабря, попало в следующий год).
     */

    function weatherInferDate(day, month) {

        var now = new Date();
        var best = null;
        var bestDiff = Infinity;
        var y;

        for (y = now.getFullYear() - 1; y <= now.getFullYear() + 1; y++) {

            var d = new Date(y, month - 1, day);

            if (d.getMonth() !== month - 1) { continue; }

            var diff = Math.abs(d.getTime() - now.getTime());

            if (diff < bestDiff) {

                bestDiff = diff;
                best = d;

            }

        }

        return best;

    }


    /* "Погода на 24 октября суббота" -> { day, month, weekday } */

    function readWeatherHeaderFromDocx(documentXml) {

        var paragraphs = docxExtractParagraphs(documentXml);
        var i;

        for (i = 0; i < paragraphs.length; i++) {

            var runs = docxGetRunsWithText(paragraphs[i].text);

            var text = docxUnescapeXml(
                weatherNormalizeSpace(
                    runs.map(function (r) { return r.text; }).join("")
                )
            );

            var m = text.match(
                /Погода\s+на\s+(\d{1,2})\s+([А-Яа-яЁё]+)(?:\s+([А-Яа-яЁё]+))?/
            );

            if (!m) { continue; }

            var day = parseInt(m[1], 10);
            var month = weatherMonthIndexFromName(m[2]);

            if (!month) { return null; }

            var weekday =
                m[3] ? WEATHER_WEEKDAY_TO_INDEX[m[3].toLowerCase()] : null;

            if (!weekday) {

                var inferred = weatherInferDate(day, month);

                weekday = inferred ? weatherWeekdayIndex(inferred) : null;

            }

            return { day: day, month: month, weekday: weekday };

        }

        return null;

    }


    /*
     * Разбирает ранее сохранённый .docx (сформированный
     * кнопкой "Создать файл") обратно в тот же
     * формат данных, что использует buildWeatherDocx —
     * просто в обратную сторону.
     */

    function readWeatherDataFromDocx(filePath) {

        return readWeatherDataFromBuffer(fs.readFileSync(filePath));

    }


    function readWeatherDataFromBuffer(buf) {

        var entries = docxReadZip(buf);
        var documentXml = docxGetEntryText(entries, "word/document.xml");

        if (documentXml === null) {

            throw new Error("word/document.xml не найден — это не .docx?");

        }

        var tables = docxExtractTables(documentXml);

        if (tables.length < 3) {

            throw new Error(
                "В файле найдено таблиц: " + tables.length +
                " (ожидалось 3) — это точно дайджест погоды?"
            );

        }

        var data = {

            regions: {},

            week: [],

            europe: {}

        };

        var r;


        /* Таблица 0 — области */

        var rows0 = docxExtractRows(tables[0].text);

        for (r = 1; r < rows0.length; r++) {

            var cells0 = docxExtractCells(rows0[r].text);

            if (cells0.length < 7) { continue; }

            var cityName = docxGetCellPlainText(cells0[0].text);
            var key = WEATHER_REGION_NAME_TO_KEY[cityName];

            if (!key) { continue; }

            data.regions[key] = {

                cloud: docxGetCellPlainText(cells0[1].text),

                wind: docxGetCellPlainText(cells0[2].text),

                precip: docxGetCellPlainText(cells0[3].text),

                tempNight: docxGetCellPlainText(cells0[4].text),

                tempDay: docxGetCellPlainText(cells0[5].text),

                humidity: docxGetCellPlainText(cells0[6].text)

            };

        }


        /* Таблица 1 — неделя по Минску */

        var rows1 = docxExtractRows(tables[1].text);

        for (r = 1; r < rows1.length; r++) {

            var cells1 = docxExtractCells(rows1[r].text);

            if (cells1.length < 4) { continue; }

            data.week.push({

                dateLabel: docxGetCellPlainText(cells1[0].text),

                cloudPrecip: docxGetCellPlainText(cells1[1].text),

                tempNight: docxGetCellPlainText(cells1[2].text),

                tempDay: docxGetCellPlainText(cells1[3].text)

            });

        }


        /* Таблица 2 — Европа */

        var rows2 = docxExtractRows(tables[2].text);

        for (r = 1; r < rows2.length; r++) {

            var cells2 = docxExtractCells(rows2[r].text);

            if (cells2.length < 3) { continue; }

            var euCity = docxGetCellPlainText(cells2[0].text);

            data.europe[euCity] = {

                cloudPrecip: docxGetCellPlainText(cells2[1].text),

                tempDay: docxGetCellPlainText(cells2[2].text)

            };

        }


        /*
         * Шапка ("Погода на 24 октября суббота") и день недели
         * для каждого дня недельной таблицы — нужны, чтобы
         * заполнить в AE "День Сегодня" (месяц / день недели /
         * дата) и "День Недели" в плашках "Плашка ДЕНЬ N".
         */

        data.header = readWeatherHeaderFromDocx(documentXml);

        var w;

        for (w = 0; w < data.week.length; w++) {

            var wm = (data.week[w].dateLabel || "").match(
                /(\d{1,2})\s+([А-Яа-яЁё]+)/
            );

            if (!wm) { continue; }

            var wMonth = weatherMonthIndexFromName(wm[2]);

            if (!wMonth) { continue; }

            var wDate = weatherInferDate(parseInt(wm[1], 10), wMonth);

            if (wDate) {

                data.week[w].weekday = weatherWeekdayIndex(wDate);

            }

        }


        return data;

    }


    function pickWeatherDocxNative() {

        if (
            !window.cep ||
            !window.cep.fs ||
            !window.cep.fs.showOpenDialogEx
        ) {

            alert(
                "Диалог выбора файла недоступен " +
                "в этой сборке CEP."
            );

            return;

        }

        var result =
            window.cep.fs.showOpenDialogEx(
                false,
                false,
                "Выберите .docx с погодой",
                "",
                ["docx"]
            );

        if (
            !result ||
            result.err ||
            !result.data ||
            !result.data.length
        ) {

            return;

        }

        return result.data[0];

    }


    function runWeatherFillAe() {

        if (!fs) {

            alert(
                "Node.js API недоступен — чтение .docx " +
                "невозможно в этой сборке CEP."
            );

            return;

        }

        var filePath = pickWeatherDocxNative();

        if (!filePath) { return; }

        if (!jsxLoaded) {

            alert(
                "Скрипт Nx ещё загружается.\n\n" +
                "Подождите секунду и повторите."
            );

            return;

        }

        var data;

        try {

            data = readWeatherDataFromDocx(filePath);

        } catch (error) {

            alert(
                "Не удалось прочитать файл.\n\n" +
                (error && error.message ? error.message : String(error))
            );

            return;

        }

        if (!jsxLoaded) {

            alert(
                "Скрипт Nx ещё загружается.\n\n" +
                "Подождите секунду и попробуйте ещё раз."
            );

            return;

        }

        setWeatherStatus("Заполняю композиции в AE…", false, false);

        applyWeatherToAe(data, []);

    }


    if (weatherFillAeButton) {

        weatherFillAeButton.addEventListener(
            "click",
            runWeatherFillAe
        );

    }


    /* =====================================================
       START
    ===================================================== */

    loadJSX();


})();
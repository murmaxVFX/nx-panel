/*
 * Темы панели. Берёт все цвета из css/styles.css и переводит
 * их в выбранный оттенок. Яркость каждого цвета сохраняется,
 * поэтому текст остаётся читаемым.
 */
(function () {

    "use strict";

    var KEY = "nx.theme";
    var BASE_SATURATION = 70;

    var PRESETS = [
        [213, 70], [190, 75], [165, 65], [130, 55], [80, 60], [45, 80],
        [22, 80], [350, 70], [320, 65], [275, 60], [245, 65], [213, 0]
    ];

    var byId = function (id) { return document.getElementById(id); };

    var button = byId("themeButton");
    var box = byId("themeBox");
    var swatches = byId("themeSwatches");
    var hueInput = byId("themeHue");
    var satInput = byId("themeSat");
    var resetButton = byId("themeReset");

    var sourceCss = null;
    var styleEl = null;

    function readCss() {
        if (sourceCss !== null) { return sourceCss; }
        try {
            var root = decodeURI(window.__adobe_cep__.getSystemPath("extension"))
                .replace(/^file:\/\/\/(?=[a-zA-Z]:)/, "")
                .replace(/^file:\/\//, "");
            sourceCss = require("fs").readFileSync(root + "/css/styles.css", "utf8");
        } catch (error) {
            try {
                var xhr = new XMLHttpRequest();
                xhr.open("GET", "css/styles.css", false);
                xhr.send();
                sourceCss = xhr.responseText || null;
            } catch (ignored) {}
        }
        return sourceCss;
    }

    function toHsl(r, g, b) {
        r /= 255; g /= 255; b /= 255;
        var max = Math.max(r, g, b), min = Math.min(r, g, b);
        var l = (max + min) / 2, d = max - min;
        var s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
        return { s: s, l: l };
    }

    function recolor(css, hue, sat) {

        function convert(r, g, b, alpha) {
            var c = toHsl(r, g, b);
            /* белый, чёрный и чистые серые не трогаем */
            if (c.s < 0.08 || c.l > 0.985 || c.l < 0.01) { return null; }
            var s = Math.min(1, c.s * sat / BASE_SATURATION);
            return "hsla(" + hue + ", " + (s * 100).toFixed(1) + "%, " +
                (c.l * 100).toFixed(1) + "%, " + alpha + ")";
        }

        return css
            .replace(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)/g,
                function (all, r, g, b, a) {
                    return convert(+r, +g, +b, a === undefined ? 1 : a) || all;
                })
            .replace(/#([0-9a-f]{6}|[0-9a-f]{3})\b(?=[^{}]*[;}])/gi,
                function (all, hex) {
                    if (hex.length === 3) { hex = hex.replace(/./g, "$&$&"); }
                    var n = parseInt(hex, 16);
                    return convert(n >> 16, (n >> 8) & 255, n & 255, 1) || all;
                })
            /* пути к картинкам считаются уже от index.html */
            .replace(/url\((["']?)(?!data:|https?:|file:|#)/g, "url($1css/");

    }

    /*
     * Красные и зелёные плашки «ошибка / готово» сохраняют
     * свой цвет: он несёт смысл.
     */
    function keepStatusColors(css) {
        return (css.match(/\.weather-status\.is-(?:error|done)\s*\{[^}]*\}/g) || []).join("\n");
    }

    function apply(theme) {

        if (styleEl) {
            styleEl.parentNode.removeChild(styleEl);
            styleEl = null;
        }

        if (!theme) { return; }

        var css = readCss();

        if (!css) { return; }

        styleEl = document.createElement("style");
        styleEl.textContent =
            recolor(css, theme.h, theme.s) + "\n" + keepStatusColors(css);
        document.head.appendChild(styleEl);

    }

    function save(theme) {
        try {
            if (theme) { window.localStorage.setItem(KEY, JSON.stringify(theme)); }
            else { window.localStorage.removeItem(KEY); }
        } catch (ignored) {}
    }

    function load() {
        try {
            return JSON.parse(window.localStorage.getItem(KEY));
        } catch (ignored) {
            return null;
        }
    }

    function choose(h, s) {
        var theme = { h: Number(h), s: Number(s) };
        hueInput.value = theme.h;
        satInput.value = theme.s;
        apply(theme);
        save(theme);
    }

    PRESETS.forEach(function (preset) {
        var swatch = document.createElement("button");
        swatch.type = "button";
        swatch.className = "theme-swatch";
        swatch.style.background =
            "hsl(" + preset[0] + ", " + preset[1] + "%, 52%)";
        swatch.addEventListener("click", function () {
            choose(preset[0], preset[1]);
        });
        swatches.appendChild(swatch);
    });

    [hueInput, satInput].forEach(function (input) {
        input.addEventListener("input", function () {
            choose(hueInput.value, satInput.value);
        });
    });

    resetButton.addEventListener("click", function () {
        hueInput.value = 213;
        satInput.value = BASE_SATURATION;
        apply(null);
        save(null);
    });

    button.addEventListener("click", function () {
        var opening = box.style.display === "none";
        box.style.display = opening ? "" : "none";
        if (opening) { byId("mailBox").style.display = "none"; }
    });

    byId("mailButton").addEventListener("click", function () {
        box.style.display = "none";
    });

    var saved = load();

    if (saved) { choose(saved.h, saved.s); }

})();

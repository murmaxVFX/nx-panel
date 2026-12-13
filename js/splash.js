/*
 * Заставка при запуске: логотип и линия загрузки.
 * Линия растёт, пока панель загружается и проверяет обновления,
 * затем доходит до конца, гаснет, и заставка плавно растворяется.
 */
(function () {

    "use strict";

    var splash = document.getElementById("splash");
    var fill = document.getElementById("splashFill");

    if (!splash || !fill) { return; }

    var bar = fill.parentNode;
    var MIN_MS = 1900;        /* минимум, чтобы успеть увидеть анимацию */
    var MAX_MS = 6000;        /* дольше не ждём даже без ответа сети */
    var started = Date.now();
    var progress = 0;
    var loaded = document.readyState === "complete";
    var updated = true;
    var finished = false;

    /* ждём проверку обновлений, только если она включена */
    var cfg = window.NX_UPDATE || {};

    function waitsForUpdate() {
        return !!(cfg.owner && cfg.repo && cfg.auto !== false);
    }

    if (waitsForUpdate() && !window.NxUpdateDone) {
        updated = false;
        document.addEventListener("nx-update-done", function () { updated = true; });
    }

    window.addEventListener("load", function () { loaded = true; });

    function set(value) {
        progress = Math.max(progress, Math.min(1, value));
        fill.style.transform = "scaleX(" + progress + ")";
    }

    function finish() {

        if (finished) { return; }
        finished = true;
        clearInterval(timer);

        set(1);

        /* линия доходит до конца -> гаснет -> растворяется заставка */
        setTimeout(function () { bar.classList.add("is-done"); }, 450);

        setTimeout(function () {
            splash.classList.add("is-hiding");
            setTimeout(function () {
                if (splash.parentNode) { splash.parentNode.removeChild(splash); }
            }, 900);
        }, 800);

    }

    var timer = setInterval(function () {

        var elapsed = Date.now() - started;

        /* плавно ползёт к 90%, пока идёт загрузка */
        set(progress + (0.9 - progress) * 0.07);

        if (elapsed >= MAX_MS || (elapsed >= MIN_MS && loaded && updated)) {
            finish();
        }

    }, 80);

    set(0.08);

})();

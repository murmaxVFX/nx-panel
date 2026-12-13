/*
 * Заставка при запуске: логотип и линия загрузки.
 * Линия двигается плавно (покадрово, с затуханием скорости), пока панель
 * загружается и проверяет обновления, затем доходит до конца, гаснет,
 * и заставка растворяется.
 */
(function () {

    "use strict";

    var splash = document.getElementById("splash");
    var fill = document.getElementById("splashFill");

    if (!splash || !fill) { return; }

    var bar = fill.parentNode;
    var MIN_MS = 1900;        /* минимум, чтобы успеть увидеть анимацию */
    var MAX_MS = 6000;        /* дольше не ждём даже без ответа сети */
    var CREEP_MS = 1300;      /* чем больше, тем медленнее ползёт линия */

    var started = Date.now();
    var last = performance.now();
    var shown = 0;
    var loaded = document.readyState === "complete";
    var updated = true;
    var finishing = false;
    var closed = false;

    /* ждём проверку обновлений, только если она включена */
    var cfg = window.NX_UPDATE || {};

    if (cfg.owner && cfg.repo && cfg.auto !== false && !window.NxUpdateDone) {
        updated = false;
        document.addEventListener("nx-update-done", function () { updated = true; });
    }

    window.addEventListener("load", function () { loaded = true; });

    function draw() {
        fill.style.transform = "scaleX(" + shown.toFixed(4) + ")";
    }

    /* линия доходит до конца -> гаснет -> растворяется заставка */
    function close() {

        if (closed) { return; }
        closed = true;

        setTimeout(function () { bar.classList.add("is-done"); }, 250);

        setTimeout(function () {
            splash.classList.add("is-hiding");
            setTimeout(function () {
                if (splash.parentNode) { splash.parentNode.removeChild(splash); }
            }, 900);
        }, 600);

    }

    function frame(now) {

        var dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        var elapsed = Date.now() - started;
        var target, rate;

        last = now;

        if (!finishing) {
            /* плавная кривая: быстро в начале, медленнее к 90% */
            target = Math.max(0.08, 0.9 * (1 - Math.exp(-elapsed / CREEP_MS)));
            rate = 6;
            if (elapsed >= MAX_MS || (elapsed >= MIN_MS && loaded && updated)) {
                finishing = true;
            }
        } else {
            target = 1;
            rate = 4.5;
        }

        /* экспоненциальное сглаживание не зависит от частоты кадров */
        shown += (target - shown) * (1 - Math.exp(-rate * dt));

        if (finishing && shown > 0.996) {
            shown = 1;
            draw();
            close();
            return;
        }

        draw();
        requestAnimationFrame(frame);

    }

    draw();
    requestAnimationFrame(frame);

    /* на случай, если окно было скрыто и кадры не рисовались */
    setTimeout(close, MAX_MS + 3000);

})();

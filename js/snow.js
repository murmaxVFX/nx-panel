/*
 * Снег для панели Nx + переключатель со снежинкой.
 * Порт движка из SnowOverlay / snow store:
 *  - падающие хлопья (пуховые и кристаллы, 3 слоя глубины, мерцание);
 *  - сугробы на верхних краях элементов панели и на «полу» панели;
 *  - блёстки на сугробах, ветер, порывы;
 *  - курсор сметает снег, клик разбрасывает хлопья.
 * Состояние хранится в localStorage под ключом ps-snow (on / off).
 */
(function () {

    "use strict";

    var STORE_KEY = "ps-snow";

    /* ---------- константы сугробов ---------- */
    var KERNEL = [0.04, 0.11, 0.21, 0.28, 0.21, 0.11, 0.04];
    var KR = 3;
    var SLOPE_LIMIT = 1.05, RELAX_RATE = 0.28;
    var EQ_RATIO = 0.72, MELT_RATE = 0.055;
    var VISIBLE_MIN = 0.18, SETTLE_EPS = 0.008, VISUAL_DELTA = 0.025;
    var CORNER_FACTOR = 0.36, RAMP_MIN = 14, RAMP_PAD = 12;
    var SHAKE_MIN = 22, SHAKE_RANGE = 180, SHAKE_MAX = 0.35;
    var BRUSH_YF = 0.65, BRUSH_BASE = 0.38, BRUSH_SPEED = 900, BRUSH_MAX = 0.88;
    var BRUSH_SPAWN = 0.45, BRUSH_UP = 45, BRUSH_VY = 0.25;
    var BUCKET = 4, PAD_L = 2;

    var MAX_HEIGHT = { badge: 6, button: 7, card: 9, input: 6, floor: 14 };
    var MIN_W = 26, MIN_H = 16, TOP_MIN = 20, DEDUPE_DY = 8, DEDUPE_DX = 10;

    /* ---------- константы хлопьев ---------- */
    var MAX_DT = 0.05, MAX_DPR = 2;
    var FLAKE_MIN = 42, FLAKE_MAX = 230, FLAKE_AREA = 6800, BURST_MAX = 260;
    var PTR_R = 128, PTR_PUSH = 520, PTR_VEL = 0.48, BRUSH_R = 42;
    var PTR_IDLE_MS = 160, PTR_DECAY = 0.82;
    var BURST_R = 155, BURST_POWER = 280;
    var WIND_BASE = 10, WIND_A = 18, WIND_B = 9, GUST_DECAY = 1.35;
    var LAND_SURF = 0.35, LAND_FLOOR = 0.6, LAND_BAND = 14, DEPOSIT_MUL = 0.9;
    var CAP_FRACTION = 0.96, BURST_GRAV = 290, BURST_DRAG = 1.9, DOM_SYNC_MS = 100;
    var FALL_SCALE = 0.5;      /* скорость падения (1 = как в оригинале) */
    var CRYSTALS = ["crystalA", "crystalB", "crystalC"];
    var LAYERS_BASE = [
        { depthMin: 0.25, depthMax: 0.45, radiusMin: 1.8, radiusMax: 3.1, speedMin: 24, speedMax: 42, opacityMin: 0.28, opacityMax: 0.5 },
        { depthMin: 0.52, depthMax: 0.78, radiusMin: 2.8, radiusMax: 5.2, speedMin: 42, speedMax: 72, opacityMin: 0.55, opacityMax: 0.84 },
        { depthMin: 0.85, depthMax: 1.15, radiusMin: 5.4, radiusMax: 9.2, speedMin: 64, speedMax: 102, opacityMin: 0.76, opacityMax: 0.96 }
    ];

    var LAYERS = LAYERS_BASE.map(function (l) {
        return {
            depthMin: l.depthMin, depthMax: l.depthMax,
            radiusMin: l.radiusMin, radiusMax: l.radiusMax,
            speedMin: l.speedMin * FALL_SCALE, speedMax: l.speedMax * FALL_SCALE,
            opacityMin: l.opacityMin, opacityMax: l.opacityMax
        };
    });

    var PALETTE = {
        core: "rgba(255, 255, 255, 0.98)",
        halo: "rgba(186, 230, 253, 0.5)",
        stroke: "rgba(255, 255, 255, 0.96)",
        puffMid: "rgba(232, 244, 255, 0.85)",
        puffEdge: "rgba(186, 230, 253, 0)",
        sparkle: "rgba(255, 255, 255, 0.95)",
        fillTop: "rgba(255, 255, 255, 0.97)",
        fillMid: "rgba(226, 243, 255, 0.92)",
        fillBottom: "rgba(147, 197, 253, 0.56)",
        crest: "rgba(255, 255, 255, 0.72)",
        glow: "rgba(125, 211, 252, 0.16)"
    };

    /* ---------- утилиты ---------- */

    function smooth(v) {
        var t = Math.max(0, Math.min(1, v));
        return t * t * (3 - 2 * t);
    }

    function makeRandom(seed) {
        var s = (seed >>> 0) || 305419896;
        function next() {
            s = (s + 0x6d2b79f5) >>> 0;
            var e = Math.imul(s ^ (s >>> 15), 1 | s);
            e = (e + Math.imul(e ^ (e >>> 7), 61 | e)) ^ e;
            return ((e ^ (e >>> 14)) >>> 0) / 4294967296;
        }
        function range(a, b) { return a + next() * (b - a); }
        function int(a, b) { return Math.floor(range(a, b + 1)); }
        return { next: next, range: range, int: int };
    }

    function bucketCount(width) { return Math.max(2, Math.ceil(width / BUCKET)); }

    function cornerInset(x, rect) {
        var rl = rect.radiusLeft, rr = rect.radiusRight, d;
        if (rl > 0 && x < rl) {
            d = rl - Math.max(0, x);
            return rl - Math.sqrt(Math.max(0, rl * rl - d * d));
        }
        if (rr > 0 && x > rect.width - rr) {
            d = Math.min(rect.width, x) - (rect.width - rr);
            return rr - Math.sqrt(Math.max(0, rr * rr - d * d));
        }
        return 0;
    }

    function makeSparkles(width, rnd) {
        var n = Math.max(2, Math.min(16, Math.round(width / 75))), out = [], i;
        for (i = 0; i < n; i++) {
            out.push({
                offsetRatio: rnd.range(0.1, 0.9),
                phase: rnd.range(0, Math.PI * 2),
                size: rnd.range(1.4, 2.8),
                speed: rnd.range(1.6, 3.4)
            });
        }
        return out;
    }

    function resample(src, len) {
        var out = new Float32Array(len), i;
        if (!src.length || !len) { return out; }
        if (src.length === 1) {
            for (i = 0; i < len; i++) { out[i] = src[0]; }
            return out;
        }
        var last = src.length - 1, den = Math.max(1, len - 1);
        for (i = 0; i < len; i++) {
            var p = i / den * last, a = Math.floor(p), b = Math.min(last, a + 1), f = p - a;
            out[i] = src[a] + (src[b] - src[a]) * f;
        }
        return out;
    }

    /* =====================================================
       СУГРОБ НА ОДНОЙ ПОВЕРХНОСТИ
    ===================================================== */

    function Surface(kind, rect, maxHeight, rnd) {
        this.kind = kind;
        this.rect = rect;
        this.maxHeight = maxHeight;
        this.buckets = new Float32Array(bucketCount(rect.width));
        this.sparkles = makeSparkles(rect.width, rnd);
        this.reverse = false;
        this.settled = true;
        this.volume = 0;
        this.version = 1;
        this.pending = 0;
    }

    Surface.prototype = {

        hasSnow: function () { return this.volume >= VISIBLE_MIN; },

        bump: function () { this.version += 1; this.pending = 0; },

        baseY: function (x) {
            return this.kind === "floor" ? this.rect.top : this.rect.top + cornerInset(x, this.rect);
        },

        maxAt: function (i) {
            if (this.kind === "floor") { return this.maxHeight; }
            var len = this.buckets.length;
            if (i <= 0 || i >= len - 1) { return 0; }
            var r = this.rect;
            var x = Math.min(r.width, (i + 0.5) * BUCKET);
            var rl = r.radiusLeft * CORNER_FACTOR, rr = r.radiusRight * CORNER_FACTOR;
            if (x <= rl || x >= r.width - rr) { return 0; }
            var al = Math.max(RAMP_MIN, r.radiusLeft + RAMP_PAD);
            var ar = Math.max(RAMP_MIN, r.radiusRight + RAMP_PAD);
            return this.maxHeight * Math.min(smooth((x - rl) / al), smooth((r.width - rr - x) / ar));
        },

        heightAt: function (px) {
            var x = px - this.rect.left;
            if (x < 0 || x > this.rect.width) { return 0; }
            var p = (x - 2) / BUCKET, last = this.buckets.length - 1;
            if (p <= 0) { return this.buckets[0] || 0; }
            if (p >= last) { return this.buckets[last] || 0; }
            var i = Math.floor(p), j = Math.min(last, i + 1), f = p - i, a = this.buckets[i] || 0;
            return a + ((this.buckets[j] || 0) - a) * f;
        },

        /* хлопья ложатся в сугроб; возвращает остаток, не поместившийся */
        deposit: function (px, amount) {
            var x = px - this.rect.left;
            if (x < 0 || x > this.rect.width || amount <= 0) { return amount; }
            var c = Math.floor(x / BUCKET), rest = 0, added = 0, e;
            for (e = -3; e <= KR; e++) {
                var idx = c + e, part = amount * (KERNEL[e + KR] || 0);
                if (idx < 0 || idx >= this.buckets.length) { rest += part; continue; }
                var cap = this.maxAt(idx), cur = this.buckets[idx] || 0;
                var next = Math.min(cap, cur + part), gain = Math.max(0, next - cur);
                this.buckets[idx] = next;
                added += gain;
                rest += part - gain;
            }
            if (added > 0) {
                this.volume += added;
                this.settled = false;
                if (added >= SETTLE_EPS) { this.bump(); }
            }
            return rest;
        },

        relax: function (dt) {
            if (!this.hasSnow() || this.settled) { return; }
            var slope = this.sweepSlopes(), melt = this.melt(dt);
            var delta = Math.max(slope, melt.maxDelta);
            this.volume = melt.sum;
            this.pending += delta;
            if (this.pending >= VISUAL_DELTA) { this.bump(); }
            if (delta < SETTLE_EPS && !melt.melting) { this.settled = true; }
        },

        sweepSlopes: function () {
            var len = this.buckets.length, m = 0, i;
            if (this.reverse) {
                for (i = len - 2; i >= 0; --i) { m = Math.max(m, this.relaxPair(i)); }
            } else {
                for (i = 0; i < len - 1; i++) { m = Math.max(m, this.relaxPair(i)); }
            }
            this.reverse = !this.reverse;
            return m;
        },

        relaxPair: function (i) {
            var a = this.buckets[i] || 0, b = this.buckets[i + 1] || 0, d = a - b;
            if (Math.abs(d) <= SLOPE_LIMIT) { return 0; }
            var move = (Math.abs(d) - SLOPE_LIMIT) * RELAX_RATE;
            if (d > 0) { this.buckets[i] = a - move; this.buckets[i + 1] = b + move; }
            else { this.buckets[i] = a + move; this.buckets[i + 1] = b - move; }
            return move;
        },

        melt: function (dt) {
            var len = this.buckets.length, eq = this.maxHeight * EQ_RATIO, step = MELT_RATE * dt;
            var sum = 0, maxDelta = 0, melting = false, i;
            for (i = 0; i < len; i++) {
                var cap = this.maxAt(i), old = this.buckets[i] || 0, v = Math.min(cap, old);
                if (v > eq) {
                    v = Math.max(eq, v - step);
                    if (v > eq) { melting = true; }
                }
                if (v < VISIBLE_MIN * 0.25) { v = 0; }
                maxDelta = Math.max(maxDelta, Math.abs(old - v));
                this.buckets[i] = v;
                sum += v;
            }
            return { melting: melting, maxDelta: maxDelta, sum: sum };
        },

        /* курсор сметает снег; возвращает частицы */
        brush: function (px, py, radius, vx, vy) {
            if (!this.hasSnow()) { return []; }
            var top = this.rect.top;
            if (px < this.rect.left - radius || px > this.rect.right + radius ||
                py < top - this.maxHeight - radius || py > top + radius * BRUSH_YF) { return []; }
            var power = Math.min(BRUSH_MAX, BRUSH_BASE + Math.hypot(vx, vy) / BRUSH_SPEED);
            var from = Math.max(0, Math.floor((px - radius - this.rect.left) / BUCKET));
            var to = Math.min(this.buckets.length - 1, Math.ceil((px + radius - this.rect.left) / BUCKET));
            var out = [], removed = 0, i;
            for (i = from; i <= to; i++) {
                var h = this.buckets[i] || 0;
                if (h < VISIBLE_MIN) { continue; }
                var lx = (i + 0.5) * BUCKET, wx = this.rect.left + lx;
                var by = this.baseY(lx), wy = by - h * 0.55;
                var dist = Math.hypot(wx - px, wy - py);
                if (dist >= radius) { continue; }
                var k = 1 - dist / radius, cut = h * Math.min(1, k * power * 1.45);
                if (cut <= 0) { continue; }
                this.buckets[i] = Math.max(0, h - cut);
                removed += cut;
                if (cut >= BRUSH_SPAWN) {
                    var side = wx >= px ? 1 : -1;
                    out.push({
                        x: wx, y: by - h * 0.7,
                        vx: vx * 0.42 + side * (25 + k * 55),
                        vy: Math.min(-45, vy * BRUSH_VY - BRUSH_UP * k),
                        amount: cut
                    });
                }
            }
            if (removed > 0) {
                this.volume = Math.max(0, this.volume - removed);
                this.settled = false;
                this.bump();
            }
            return out;
        },

        /* стряхивание доли снега */
        shake: function (fraction, rnd) {
            if (!this.hasSnow() || fraction <= 0) { return []; }
            var f = Math.min(1, fraction), out = [], removed = 0;
            var every = Math.max(2, Math.floor(this.buckets.length / 22)), i;
            for (i = 0; i < this.buckets.length; i++) {
                var h = this.buckets[i] || 0;
                if (h < VISIBLE_MIN) { continue; }
                var cut = h * f;
                this.buckets[i] = h - cut;
                removed += cut;
                if (i % every === 0 && cut >= BRUSH_SPAWN * 0.6) {
                    var lx = (i + 0.5) * BUCKET;
                    out.push({
                        x: this.rect.left + lx, y: this.baseY(lx) - h * 0.65,
                        vx: rnd.range(-55, 55), vy: rnd.range(-90, -25), amount: cut * 1.4
                    });
                }
            }
            if (removed > 0) {
                this.volume = Math.max(0, this.volume - removed);
                this.settled = false;
                this.bump();
            }
            return out;
        },

        dissolveAll: function (rnd) { return this.shake(1, rnd); },

        populate: function (fill, rnd) {
            var n = Math.max(0, Math.min(1, fill));
            var p1 = rnd.range(0, Math.PI * 2), p2 = rnd.range(0, Math.PI * 2);
            var len = this.buckets.length, sum = 0, i;
            for (i = 0; i < len; i++) {
                var cap = this.maxAt(i), s = len > 1 ? i / (len - 1) : 0.5;
                var wave = 0.78 + 0.15 * Math.sin(s * Math.PI * 2.4 + p1) + 0.1 * Math.cos(s * Math.PI * 5.2 + p2);
                var v = Math.min(cap, Math.max(this.buckets[i] || 0, cap * n * wave));
                this.buckets[i] = v;
                sum += v;
            }
            this.volume = sum;
            this.settled = false;
            this.bump();
        },

        recalc: function () {
            var sum = 0, i;
            for (i = 0; i < this.buckets.length; i++) {
                var v = Math.min(this.maxAt(i), this.buckets[i] || 0);
                this.buckets[i] = v;
                sum += v;
            }
            this.volume = sum;
        },

        /* обновить прямоугольник; при сильном сдвиге стряхнуть снег */
        syncRect: function (rect, rnd, maxHeight, allowShake) {
            var dy = Math.abs(rect.top - this.rect.top);
            var oldW = this.rect.width, oldH = this.maxHeight;
            var oldL = this.rect.radiusLeft, oldR = this.rect.radiusRight;
            if (maxHeight !== undefined) { this.maxHeight = maxHeight; }
            var len = bucketCount(rect.width);
            if (len !== this.buckets.length) {
                this.buckets = resample(this.buckets, len);
                this.sparkles = makeSparkles(rect.width, rnd);
            }
            this.rect = rect;
            if (Math.abs(rect.width - oldW) > 0.5 || this.maxHeight !== oldH ||
                rect.radiusLeft !== oldL || rect.radiusRight !== oldR) {
                this.recalc();
                this.settled = false;
                this.bump();
            }
            if (allowShake && dy >= SHAKE_MIN && this.hasSnow() && rect.visible) {
                return this.shake(SHAKE_MAX * Math.min(1, (dy - SHAKE_MIN) / SHAKE_RANGE), rnd);
            }
            return [];
        }
    };

    /* =====================================================
       ОТРИСОВКА СУГРОБОВ (кэш на каждую поверхность)
    ===================================================== */

    var CREST_K = 0.22, CREST_MAX = 3.2, SPARKLE_MIN = 3.2, SPARKLE_THR = 0.25;
    var RUN_MIN = 0.24, TOP_PAD = 4, BOT_PAD = 6;

    function findRuns(b) {
        var runs = [], start = -1, peak = 0, i;
        for (i = 0; i < b.length; i++) {
            var v = b[i] || 0;
            if (v >= RUN_MIN) {
                if (start === -1) { start = i; peak = v; }
                else if (v > peak) { peak = v; }
            } else if (start !== -1) {
                runs.push({ s: Math.max(0, start - 1), e: i, peak: peak });
                start = -1; peak = 0;
            }
        }
        if (start !== -1) { runs.push({ s: Math.max(0, start - 1), e: b.length - 1, peak: peak }); }
        return runs;
    }

    function px(s, i) {
        var n = s.buckets.length;
        return i <= 0 ? 0 : i >= n - 1 ? s.rect.width : Math.min(s.rect.width, (i + 0.5) * BUCKET);
    }

    function py(s, x, base) {
        return s.kind === "floor" ? base : base + cornerInset(x, s.rect);
    }

    function crestPath(c, s, run, ox, base) {
        var b = s.buckets, x0 = px(s, run.s), y0 = py(s, x0, base) - (b[run.s] || 0), i;
        c.moveTo(ox + x0, y0);
        for (i = run.s; i < run.e; i++) {
            var xa = px(s, i), ya = py(s, xa, base) - (b[i] || 0);
            var xb = px(s, i + 1), yb = py(s, xb, base) - (b[i + 1] || 0);
            c.quadraticCurveTo(ox + xa, ya, ox + (xa + xb) * 0.5, (ya + yb) * 0.5);
        }
        var xe = px(s, run.e), ye = py(s, xe, base) - (b[run.e] || 0);
        c.lineTo(ox + xe, ye);
    }

    function bottomPath(c, s, run, ox, base) {
        var b = s.buckets, xs = px(s, run.s), xe = px(s, run.e), i;
        if (s.kind === "floor") {
            c.lineTo(ox + xe, base + 2);
            c.lineTo(ox + xs, base + 2);
        } else {
            for (i = run.e; i > run.s; --i) {
                var h1 = b[i] || 0, h0 = b[i - 1] || 0;
                var x1 = px(s, i), y1 = py(s, x1, base) + Math.min(CREST_MAX, h1 * CREST_K);
                var x0 = px(s, i - 1), y0 = py(s, x0, base) + Math.min(CREST_MAX, h0 * CREST_K);
                c.quadraticCurveTo(ox + x1, y1, ox + (x1 + x0) * 0.5, (y1 + y0) * 0.5);
            }
            c.lineTo(ox + xs, py(s, xs, base));
        }
    }

    function buildEntry(s, dpr, prev) {
        var inset = s.kind === "floor" ? 0 : Math.max(s.rect.radiusLeft, s.rect.radiusRight) * 0.65;
        var origin = Math.ceil(s.maxHeight + TOP_PAD);
        var w = Math.max(4, Math.ceil(s.rect.width + 4));
        var h = Math.max(8, Math.ceil(origin + inset + CREST_MAX + BOT_PAD));
        var cw = Math.round(w * dpr), ch = Math.round(h * dpr);
        var cv = prev ? prev.canvas : document.createElement("canvas");
        if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
        var c = cv.getContext("2d");
        if (c) {
            c.setTransform(dpr, 0, 0, dpr, 0, 0);
            c.clearRect(0, 0, w, h);
            var runs = findRuns(s.buckets), r;
            for (r = 0; r < runs.length; r++) {
                var run = runs[r];
                var gy0 = origin - Math.max(2.5, run.peak);
                var gy1 = origin + inset * 0.35 + (s.kind === "floor" ? 2 : Math.min(CREST_MAX, run.peak * CREST_K));
                var g = c.createLinearGradient(0, gy0, 0, gy1);
                g.addColorStop(0, PALETTE.fillTop);
                g.addColorStop(0.62, PALETTE.fillMid);
                g.addColorStop(1, PALETTE.fillBottom);
                c.beginPath();
                crestPath(c, s, run, PAD_L, origin);
                bottomPath(c, s, run, PAD_L, origin);
                c.closePath();
                c.strokeStyle = PALETTE.glow;
                c.lineWidth = 3;
                c.lineJoin = "round";
                c.stroke();
                c.fillStyle = g;
                c.fill();
                c.beginPath();
                crestPath(c, s, run, PAD_L, origin);
                c.strokeStyle = PALETTE.crest;
                c.lineWidth = 0.85;
                c.lineCap = "round";
                c.lineJoin = "round";
                c.stroke();
            }
        }
        return { canvas: cv, w: w, h: h, originY: origin, version: s.version, dpr: dpr };
    }

    /* =====================================================
       АТЛАС СПРАЙТОВ
    ===================================================== */

    var ARMS = 6, ARM_STEP = Math.PI * 2 / ARMS;

    function spriteCanvas(size, dpr) {
        var cv = document.createElement("canvas");
        cv.width = Math.round(size * dpr);
        cv.height = Math.round(size * dpr);
        var c = cv.getContext("2d");
        if (c) { c.scale(dpr, dpr); }
        return { cv: cv, c: c };
    }

    function puff(size, dpr) {
        var o = spriteCanvas(size, dpr);
        if (!o.c) { return o.cv; }
        var m = size / 2, r = m - 2;
        var g = o.c.createRadialGradient(m, m, 0, m, m, r);
        g.addColorStop(0, PALETTE.core);
        g.addColorStop(0.45, PALETTE.puffMid);
        g.addColorStop(1, PALETTE.puffEdge);
        o.c.fillStyle = g;
        o.c.beginPath();
        o.c.arc(m, m, r, 0, Math.PI * 2);
        o.c.fill();
        return o.cv;
    }

    function armPath(c, len, type) {
        var a, b;
        c.moveTo(0, 0);
        c.lineTo(0, -len);
        if (type === "A") {
            a = -len * 0.45; b = len * 0.32;
            c.moveTo(0, a); c.lineTo(-b * 0.86, a - b * 0.5);
            c.moveTo(0, a); c.lineTo(b * 0.86, a - b * 0.5);
            a = -len * 0.74; b = len * 0.22;
            c.moveTo(0, a); c.lineTo(-b * 0.86, a - b * 0.5);
            c.moveTo(0, a); c.lineTo(b * 0.86, a - b * 0.5);
            return;
        }
        if (type === "B") {
            a = -len * 0.52; b = len * 0.28;
            c.moveTo(0, a); c.lineTo(-b, a - b * 0.55);
            c.moveTo(0, a); c.lineTo(b, a - b * 0.55);
            a = -len * 0.78; b = len * 0.14;
            c.moveTo(0, -len); c.lineTo(-b, a);
            c.moveTo(0, -len); c.lineTo(b, a);
            return;
        }
        a = -len * 0.65; b = len * 0.26;
        c.moveTo(0, a); c.lineTo(-b * 0.7, a - b * 0.7);
        c.moveTo(0, a); c.lineTo(b * 0.7, a - b * 0.7);
        a = -len * 0.34; b = len * 0.19;
        c.moveTo(0, a); c.lineTo(-b * 0.86, a - b * 0.5);
        c.moveTo(0, a); c.lineTo(b * 0.86, a - b * 0.5);
    }

    function hexPath(c, r) {
        c.beginPath();
        for (var i = 0; i < ARMS; i++) {
            var a = i * ARM_STEP - Math.PI / 2, x = Math.cos(a) * r, y = Math.sin(a) * r;
            if (i === 0) { c.moveTo(x, y); } else { c.lineTo(x, y); }
        }
        c.closePath();
    }

    function crystal(type, dpr) {
        var size = 44, o = spriteCanvas(size, dpr), i;
        if (!o.c) { return o.cv; }
        var c = o.c, m = size / 2;
        c.save();
        c.translate(m, m);
        c.lineCap = "round";
        c.lineJoin = "round";
        c.strokeStyle = PALETTE.halo;
        c.lineWidth = 3.2;
        c.shadowColor = PALETTE.halo;
        c.shadowBlur = 5;
        for (i = 0; i < ARMS; i++) {
            c.save(); c.rotate(i * ARM_STEP); c.beginPath(); armPath(c, 17, type); c.stroke(); c.restore();
        }
        hexPath(c, 4.08);
        c.stroke();
        c.shadowBlur = 0;
        c.strokeStyle = PALETTE.stroke;
        c.lineWidth = 1.5;
        for (i = 0; i < ARMS; i++) {
            c.save(); c.rotate(i * ARM_STEP); c.beginPath(); armPath(c, 17, type); c.stroke(); c.restore();
        }
        hexPath(c, 3.74);
        c.fillStyle = PALETTE.core;
        c.fill();
        c.stroke();
        c.restore();
        return o.cv;
    }

    function sparkle(dpr) {
        var o = spriteCanvas(24, dpr);
        if (o.c) {
            var c = o.c, m = 12, k = 1.6;
            c.save();
            c.translate(m, m);
            c.beginPath();
            c.moveTo(0, -10);
            c.quadraticCurveTo(k, -1.6, 10, 0);
            c.quadraticCurveTo(k, k, 0, 10);
            c.quadraticCurveTo(-1.6, k, -10, 0);
            c.quadraticCurveTo(-1.6, -1.6, 0, -10);
            c.closePath();
            c.fillStyle = PALETTE.sparkle;
            c.shadowColor = PALETTE.halo;
            c.shadowBlur = 4;
            c.fill();
            c.restore();
        }
        return o.cv;
    }

    function buildAtlas(dpr) {
        return {
            flakes: {
                puffSmall: puff(24, dpr),
                puffLarge: puff(36, dpr),
                crystalA: crystal("A", dpr),
                crystalB: crystal("B", dpr),
                crystalC: crystal("C", dpr)
            },
            grain: puff(16, dpr),
            sparkle: sparkle(dpr)
        };
    }

    /* =====================================================
       ПОВЕРХНОСТИ ИЗ DOM
    ===================================================== */

    var SELECTOR = [
        ".snow-toggle", ".logo", ".tabs",
        ".action-button", ".freeze-button", ".layer-button",
        ".text-input", ".font-size-input",
        ".add-layers-section", ".align-section", ".anchor-section",
        ".curves-section", ".icons-folder-box", ".import-icon-zone",
        "[data-snow-surface]"
    ].join(",");

    function kindOf(el) {
        var d = el.getAttribute("data-snow-surface");
        if (d === "badge" || d === "button" || d === "card" || d === "input") { return d; }
        var cl = el.classList;
        if (cl.contains("logo") || cl.contains("snow-toggle")) { return "badge"; }
        if (cl.contains("action-button") || cl.contains("freeze-button") || cl.contains("layer-button")) { return "button"; }
        if (cl.contains("text-input") || cl.contains("font-size-input")) { return "input"; }
        return "card";
    }

    function radius(value, limit) {
        var n = parseFloat(value);
        return (!isFinite(n) || n <= 0) ? 0 : Math.min(limit, n);
    }

    function dedupe(rect, list) {
        for (var i = 0; i < list.length; i++) {
            var o = list[i].rect;
            if (Math.abs(o.top - rect.top) > DEDUPE_DY) { continue; }
            if (rect.left >= o.left - DEDUPE_DX && rect.right <= o.right + DEDUPE_DX) { return true; }
        }
        return false;
    }

    function collect(width, height) {
        var out = [], nodes = document.querySelectorAll(SELECTOR), i;
        for (i = 0; i < nodes.length; i++) {
            var el = nodes[i];
            if (el.closest("[data-snow-ignore]")) { continue; }
            var r = el.getBoundingClientRect();
            if (r.width < MIN_W || r.height < MIN_H) { continue; }
            var cs = window.getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) { continue; }
            var kind = kindOf(el);
            var visible = !(r.right <= 0 || r.left >= width || r.bottom <= 0 || r.top >= height ||
                (kind !== "badge" && r.top < TOP_MIN));
            /* элементы внутри прокручиваемой вкладки: видимость верхнего края */
            var scroller = el.closest(".tab-content");
            if (scroller) {
                var sr = scroller.getBoundingClientRect();
                if (r.top < sr.top || r.top > sr.bottom - 6) { visible = false; }
            }
            var lim = r.width * 0.35;
            var rect = {
                left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width,
                visible: visible,
                radiusLeft: radius(cs.borderTopLeftRadius, lim),
                radiusRight: radius(cs.borderTopRightRadius, lim)
            };
            if (dedupe(rect, out)) { continue; }
            out.push({ key: el, kind: kind, rect: rect, maxHeight: MAX_HEIGHT[kind] });
        }
        out.push({
            key: "floor", kind: "floor", maxHeight: MAX_HEIGHT.floor,
            rect: {
                left: 0, right: width, top: height, bottom: height, width: width,
                visible: true, radiusLeft: 0, radiusRight: 0
            }
        });
        return out;
    }

    /* =====================================================
       ДВИЖОК
    ===================================================== */

    function Engine(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");
        this.rnd = makeRandom(Date.now());
        this.dpr = 1;
        this.width = 0;
        this.height = 0;
        this.flakes = [];
        this.bursts = [];
        this.surfaces = new Map();
        this.entries = new Map();
        this.raf = null;
        this.running = false;
        this.hiddenPause = false;
        this.lastMs = 0;
        this.elapsed = 0;
        this.lastSync = 0;
        this.syncNeeded = true;
        this.lastScroll = -1e4;
        this.gust = 0;
        this.pointer = { active: false, x: -1000, y: -1000, vx: 0, vy: 0, last: 0 };
        this.observers = [];
        var self = this;

        this.onResize = function () {
            var oldDpr = self.dpr;
            self.updateMetrics();
            if (self.dpr !== oldDpr) { self.atlas = buildAtlas(self.dpr); self.entries.clear(); }
            self.rebalance();
            self.syncNeeded = true;
        };
        this.onScroll = function () { self.lastScroll = performance.now(); self.syncNeeded = true; };
        this.onMove = function (e) {
            var now = performance.now();
            var dt = Math.max(0.008, Math.min(0.08, (now - self.pointer.last) / 1000));
            var p = self.pointer;
            if (p.active) {
                p.vx = p.vx * 0.45 + ((e.clientX - p.x) / dt) * 0.55;
                p.vy = p.vy * 0.45 + ((e.clientY - p.y) / dt) * 0.55;
            } else { p.vx = 0; p.vy = 0; }
            p.x = e.clientX; p.y = e.clientY; p.active = true; p.last = now;
            self.brushAtPointer();
        };
        this.onLeave = function () {
            self.pointer.active = false;
            self.pointer.vx = 0;
            self.pointer.vy = 0;
        };
        this.onDown = function (e) { self.burstAt(e.clientX, e.clientY); };
        this.onVisibility = function () {
            if (document.hidden) {
                self.hiddenPause = true;
                if (self.raf !== null) { cancelAnimationFrame(self.raf); self.raf = null; }
            } else if (self.hiddenPause && self.running) {
                self.hiddenPause = false;
                self.lastMs = performance.now();
                self.syncNeeded = true;
                self.schedule();
            }
        };
        this.onFrame = function (t) {
            self.raf = null;
            if (!self.running || self.hiddenPause) { return; }
            var dt = Math.min(MAX_DT, Math.max(0.001, (t - self.lastMs) / 1000));
            self.lastMs = t;
            self.elapsed += dt;
            if (t - self.lastSync >= (self.syncNeeded ? DOM_SYNC_MS : 400)) {
                self.syncSurfaces(t);
                self.lastSync = t;
                self.syncNeeded = false;
            }
            self.step(dt, t);
            self.render(t);
            self.schedule();
        };

        this.updateMetrics();
        this.atlas = buildAtlas(this.dpr);
    }

    Engine.prototype = {

        start: function () {
            if (this.running) { return; }
            this.running = true;
            window.addEventListener("resize", this.onResize, { passive: true });
            window.addEventListener("scroll", this.onScroll, { passive: true, capture: true });
            window.addEventListener("pointermove", this.onMove, { passive: true });
            window.addEventListener("pointerdown", this.onDown, { passive: true });
            document.documentElement.addEventListener("pointerleave", this.onLeave, { passive: true });
            document.addEventListener("visibilitychange", this.onVisibility);
            var self = this;
            if (typeof MutationObserver !== "undefined") {
                var mo = new MutationObserver(function (list) {
                    for (var i = 0; i < list.length; i++) {
                        if (list[i].target !== self.canvas) { self.syncNeeded = true; return; }
                    }
                });
                mo.observe(document.body, {
                    attributes: true, attributeFilter: ["class", "style", "open"],
                    childList: true, subtree: true
                });
                this.observers.push(mo);
            }
            if (typeof ResizeObserver !== "undefined") {
                var ro = new ResizeObserver(function () { self.syncNeeded = true; });
                ro.observe(document.body);
                this.observers.push(ro);
            }
            this.updateMetrics();
            this.syncSurfaces(performance.now());
            this.lastMs = performance.now();
            this.schedule();
        },

        stop: function () {
            if (!this.running) { return; }
            this.running = false;
            if (this.raf !== null) { cancelAnimationFrame(this.raf); this.raf = null; }
            window.removeEventListener("resize", this.onResize);
            window.removeEventListener("scroll", this.onScroll, true);
            window.removeEventListener("pointermove", this.onMove);
            window.removeEventListener("pointerdown", this.onDown);
            document.documentElement.removeEventListener("pointerleave", this.onLeave);
            document.removeEventListener("visibilitychange", this.onVisibility);
            this.observers.forEach(function (o) { o.disconnect(); });
            this.observers = [];
        },

        destroy: function () {
            this.stop();
            this.flakes.length = 0;
            this.bursts.length = 0;
            this.surfaces.clear();
            this.entries.clear();
            if (this.ctx) { this.ctx.clearRect(0, 0, this.width, this.height); }
        },

        schedule: function () {
            if (this.raf === null && this.running && !this.hiddenPause) {
                this.raf = requestAnimationFrame(this.onFrame);
            }
        },

        updateMetrics: function () {
            this.width = Math.max(1, window.innerWidth);
            this.height = Math.max(1, window.innerHeight);
            this.dpr = Math.min(MAX_DPR, Math.max(1, window.devicePixelRatio || 1));
            var w = Math.round(this.width * this.dpr), h = Math.round(this.height * this.dpr);
            if (this.canvas.width !== w) { this.canvas.width = w; }
            if (this.canvas.height !== h) { this.canvas.height = h; }
            if (this.ctx) { this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); }
        },

        targetCount: function () {
            var n = Math.round(this.width * this.height / FLAKE_AREA);
            return Math.max(FLAKE_MIN, Math.min(FLAKE_MAX, n));
        },

        rebalance: function () {
            var n = this.targetCount();
            while (this.flakes.length < n) { this.flakes.push(this.makeFlake()); }
            if (this.flakes.length > n) { this.flakes.length = n; }
        },

        makeFlake: function () {
            var rnd = this.rnd, p = rnd.next();
            var layer = p < 0.34 ? 0 : p < 0.78 ? 1 : 2, L = LAYERS[layer];
            var depth = rnd.range(L.depthMin, L.depthMax);
            var sprite;
            if (layer === 0) { sprite = "puffSmall"; }
            else if (layer === 1) { sprite = rnd.next() < 0.32 ? CRYSTALS[rnd.int(0, 2)] : "puffLarge"; }
            else { sprite = CRYSTALS[rnd.int(0, 2)]; }
            return {
                layer: layer, depth: depth,
                radius: rnd.range(L.radiusMin, L.radiusMax) * (layer === 2 && this.width < 640 ? 0.78 : 1),
                sprite: sprite,
                x: rnd.range(-20, this.width + 20), y: rnd.range(-20, this.height),
                vx: 0, vy: rnd.range(L.speedMin, L.speedMax),
                opacity: rnd.range(L.opacityMin, L.opacityMax),
                swayAmp: rnd.range(12, 34) * depth, swayFreq: rnd.range(0.7, 1.8),
                swayPhase: rnd.range(0, Math.PI * 2),
                rotation: rnd.range(0, Math.PI * 2), rotationSpeed: rnd.range(-0.9, 0.9),
                twinklePhase: rnd.range(0, Math.PI * 2), twinkleSpeed: rnd.range(1.2, 2.8)
            };
        },

        respawn: function (f) {
            var L = LAYERS[f.layer];
            f.x = this.rnd.range(-30, this.width + 30);
            f.y = this.rnd.range(-65, -8);
            f.vx = 0;
            f.vy = this.rnd.range(L.speedMin, L.speedMax);
            f.rotation = this.rnd.range(0, Math.PI * 2);
        },

        /* ---- поверхности ---- */

        syncSurfaces: function (now) {
            this.rebalance();
            var list = collect(this.width, this.height), seen = new Map(), i;
            var allowShake = now - this.lastScroll >= 450;
            for (i = 0; i < list.length; i++) {
                var it = list[i];
                seen.set(it.key, true);
                var s = this.surfaces.get(it.key);
                if (s) { this.spawn(s.syncRect(it.rect, this.rnd, it.maxHeight, allowShake), 0); }
                else { this.surfaces.set(it.key, new Surface(it.kind, it.rect, it.maxHeight, this.rnd)); }
            }
            var self = this;
            this.surfaces.forEach(function (s, key) {
                if (seen.has(key)) { return; }
                self.spawn(s.dissolveAll(self.rnd), 0);
                self.entries.delete(s);
                self.surfaces.delete(key);
            });
        },

        populate: function (fill) {
            this.syncSurfaces(performance.now());
            var self = this;
            this.surfaces.forEach(function (s) { s.populate(fill, self.rnd); });
        },

        triggerGust: function (power) {
            var dir = this.rnd.next() < 0.35 ? -1 : 1;
            this.gust = dir * Math.abs(power || 220);
            var self = this;
            this.surfaces.forEach(function (s) { self.spawn(s.shake(0.14, self.rnd), dir * 95); });
        },

        brushAtPointer: function () {
            var p = this.pointer, self = this;
            if (!p.active) { return; }
            this.surfaces.forEach(function (s) {
                if (!s.rect.visible) { return; }
                self.spawn(s.brush(p.x, p.y, BRUSH_R, p.vx, p.vy), 0);
            });
        },

        burstAt: function (x, y) {
            var i, self = this;
            for (i = 0; i < this.flakes.length; i++) {
                var f = this.flakes[i], dx = f.x - x, dy = f.y - y, d = Math.hypot(dx, dy);
                if (d >= BURST_R || d < 1) { continue; }
                var k = (1 - d / BURST_R) * f.depth;
                f.vx += dx / d * BURST_POWER * k;
                f.vy += dy / d * BURST_POWER * k - 40 * k;
            }
            this.surfaces.forEach(function (s) {
                if (!s.rect.visible) { return; }
                self.spawn(s.brush(x, y, BRUSH_R * 1.45, 0, -140), 0);
            });
        },

        spawn: function (specs, extraVx) {
            for (var i = 0; i < specs.length; i++) {
                var sp = specs[i];
                var n = Math.min(4, Math.max(1, Math.round(sp.amount * 1.1))), k;
                for (k = 0; k < n; k++) {
                    if (this.bursts.length >= BURST_MAX) { return; }
                    this.bursts.push({
                        x: sp.x + this.rnd.range(-5, 5), y: sp.y + this.rnd.range(-3, 3),
                        vx: sp.vx + extraVx + this.rnd.range(-45, 45), vy: sp.vy + this.rnd.range(-40, 15),
                        radius: this.rnd.range(1.4, 3.2), alpha: this.rnd.range(0.65, 0.95),
                        life: 0, maxLife: this.rnd.range(0.55, 1.25)
                    });
                }
            }
        },

        /* ---- симуляция ---- */

        wind: function (t) {
            return WIND_BASE + Math.sin(t * 0.37) * WIND_A + Math.cos(t * 0.89) * WIND_B + this.gust;
        },

        step: function (dt, now) {
            var p = this.pointer;
            if (p.active && now - p.last > PTR_IDLE_MS) { p.vx *= PTR_DECAY; p.vy *= PTR_DECAY; }
            this.gust *= Math.max(0, 1 - GUST_DECAY * dt);
            var wind = this.wind(this.elapsed), i;
            for (i = 0; i < this.flakes.length; i++) { this.stepFlake(this.flakes[i], dt, wind); }
            this.stepBursts(dt, wind);
            this.surfaces.forEach(function (s) { s.relax(dt); });
        },

        stepFlake: function (f, dt, wind) {
            var sway = Math.sin(this.elapsed * f.swayFreq + f.swayPhase) * f.swayAmp;
            this.pointerForce(f, dt);
            f.vx *= Math.max(0, 1 - 2.6 * dt);
            f.x += (f.vx + sway + wind * f.depth) * dt;
            var L = LAYERS[f.layer];
            var target = (L.speedMin + L.speedMax) * 0.5 * (0.85 + f.depth * 0.2);
            var prevY = f.y;
            f.vy += (target - f.vy) * Math.min(1, 2.2 * dt);
            f.y += f.vy * dt;
            f.rotation += (f.rotationSpeed + f.vx * 0.008) * dt;
            if (f.x < -40) { f.x = this.width + 40; } else if (f.x > this.width + 40) { f.x = -40; }
            if (this.tryLand(f, prevY) || f.y > this.height + 24) { this.respawn(f); }
        },

        pointerForce: function (f, dt) {
            var p = this.pointer;
            if (!p.active) { return; }
            var dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy);
            if (d >= PTR_R || d < 1) { return; }
            var k = 1 - d / PTR_R, w = k * k * f.depth, nx = dx / d, ny = dy / d;
            f.vx += (nx * PTR_PUSH + p.vx * PTR_VEL - ny * 45) * w * dt;
            f.vy += (ny * PTR_PUSH + p.vy * PTR_VEL + nx * 30) * w * dt;
        },

        tryLand: function (f, prevY) {
            if (f.layer === 0 || f.vy <= 0) { return false; }
            var found = false;
            this.surfaces.forEach(function (s) {
                if (found || !s.rect.visible || f.x < s.rect.left || f.x > s.rect.right) { return; }
                var lx = f.x - s.rect.left, h = s.heightAt(f.x), top = s.baseY(lx) - h;
                if (!(prevY <= top + 4 && f.y >= top && f.y <= top + LAND_BAND)) { return; }
                var chance = s.kind === "floor" ? LAND_FLOOR : LAND_SURF;
                if (Math.random() > chance) { return; }
                if (h < s.maxHeight * CAP_FRACTION) {
                    s.deposit(f.x, Math.max(0.25, f.radius * DEPOSIT_MUL));
                }
                found = true;
            });
            return found;
        },

        stepBursts: function (dt, wind) {
            var n = 0, i;
            for (i = 0; i < this.bursts.length; i++) {
                var b = this.bursts[i];
                b.life += dt;
                if (b.life >= b.maxLife) { continue; }
                var drag = Math.max(0, 1 - BURST_DRAG * dt);
                b.vx = b.vx * drag + wind * 0.25 * dt;
                b.vy = b.vy * drag + BURST_GRAV * dt;
                b.x += b.vx * dt;
                b.y += b.vy * dt;
                this.bursts[n++] = b;
            }
            this.bursts.length = n;
        },

        /* ---- отрисовка ---- */

        render: function (now) {
            var c = this.ctx;
            if (!c) { return; }
            var quiet = now - this.lastScroll >= 180, self = this;
            c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
            c.clearRect(0, 0, this.width, this.height);
            c.globalAlpha = 1;

            this.surfaces.forEach(function (s) {
                if (s.buckets.length < 2 || !s.hasSnow() || !s.rect.visible) { return; }
                var e = self.entries.get(s);
                if (!e || e.version !== s.version || e.dpr !== self.dpr) {
                    e = buildEntry(s, self.dpr, e);
                    self.entries.set(s, e);
                }
                c.drawImage(e.canvas, s.rect.left - PAD_L, s.rect.top - e.originY, e.w, e.h);
                if (quiet) { self.drawSparkles(s); }
            });

            this.drawFlakes();
            this.drawBursts();
            c.globalAlpha = 1;
        },

        drawSparkles: function (s) {
            var c = this.ctx, i;
            for (i = 0; i < s.sparkles.length; i++) {
                var sp = s.sparkles[i], ox = sp.offsetRatio * s.rect.width, x = s.rect.left + ox;
                var h = s.heightAt(x);
                if (h < SPARKLE_MIN) { continue; }
                var l = Math.sin(this.elapsed * sp.speed + sp.phase);
                if (l <= SPARKLE_THR) { continue; }
                var u = (l - SPARKLE_THR) / 0.75 * 0.9, d = sp.size * 3.4 * (0.7 + u * 0.45);
                var y = s.baseY(ox) - h * 0.78;
                c.globalAlpha = u;
                c.drawImage(this.atlas.sparkle, x - d * 0.5, y - d * 0.5, d, d);
            }
            c.globalAlpha = 1;
        },

        drawFlakes: function () {
            var c = this.ctx, dpr = this.dpr, rotated = false, i;
            for (i = 0; i < this.flakes.length; i++) {
                var f = this.flakes[i], img = this.atlas.flakes[f.sprite];
                var tw = 0.84 + 0.16 * Math.sin(this.elapsed * f.twinkleSpeed + f.twinklePhase);
                var size = f.radius * 2.6, half = size * 0.5;
                c.globalAlpha = f.opacity * tw;
                if (f.layer === 2 || f.sprite === "crystalA" || f.sprite === "crystalB" || f.sprite === "crystalC") {
                    var cs = Math.cos(f.rotation) * dpr, sn = Math.sin(f.rotation) * dpr;
                    c.setTransform(cs, sn, -sn, cs, f.x * dpr, f.y * dpr);
                    c.drawImage(img, -half, -half, size, size);
                    rotated = true;
                } else {
                    if (rotated) { c.setTransform(dpr, 0, 0, dpr, 0, 0); rotated = false; }
                    c.drawImage(img, f.x - half, f.y - half, size, size);
                }
            }
            if (rotated) { c.setTransform(dpr, 0, 0, dpr, 0, 0); }
            c.globalAlpha = 1;
        },

        drawBursts: function () {
            var c = this.ctx, i;
            for (i = 0; i < this.bursts.length; i++) {
                var b = this.bursts[i], t = b.life / b.maxLife, a = b.alpha * (1 - t) * (1 - t);
                if (a <= 0.02) { continue; }
                var d = b.radius * 2.5 * (1 - t * 0.3);
                c.globalAlpha = a;
                c.drawImage(this.atlas.grain, b.x - d * 0.5, b.y - d * 0.5, d, d);
            }
            c.globalAlpha = 1;
        }
    };

    /* =====================================================
       ПЕРЕКЛЮЧАТЕЛЬ
    ===================================================== */

    var button = document.getElementById("snowButton");
    var canvas = null, engine = null, hideTimer = null, enabled = false;

    function readStore() {
        try { return window.localStorage.getItem(STORE_KEY) === "on"; }
        catch (ignored) { return false; }
    }

    function writeStore(on) {
        try { window.localStorage.setItem(STORE_KEY, on ? "on" : "off"); }
        catch (ignored) {}
    }

    function turnOn() {
        if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
        if (!canvas) {
            canvas = document.createElement("canvas");
            canvas.className = "snow-overlay";
            canvas.setAttribute("aria-hidden", "true");
            document.body.appendChild(canvas);
        }
        if (!engine) {
            engine = new Engine(canvas);
            engine.start();
            engine.rebalance();
            engine.populate(0.12);
        }
        requestAnimationFrame(function () {
            if (enabled && canvas) { canvas.classList.add("is-visible"); }
        });
    }

    function turnOff() {
        if (canvas) { canvas.classList.remove("is-visible"); }
        if (hideTimer) { clearTimeout(hideTimer); }
        hideTimer = setTimeout(function () {
            if (enabled) { return; }
            if (engine) { engine.destroy(); engine = null; }
            if (canvas && canvas.parentNode) { canvas.parentNode.removeChild(canvas); }
            canvas = null;
        }, 450);
    }

    function setEnabled(on, save) {
        enabled = !!on;
        if (button) {
            button.classList.toggle("is-on", enabled);
            button.setAttribute("aria-checked", enabled ? "true" : "false");
        }
        if (save) { writeStore(enabled); }
        if (enabled) { turnOn(); } else { turnOff(); }
    }

    if (button) {
        button.addEventListener("click", function () { setEnabled(!enabled, true); });
    }

    /* логотип: порыв ветра, если снег включён */
    var logo = document.getElementById("logoButton");
    if (logo) {
        logo.addEventListener("click", function () {
            if (engine) { engine.triggerGust(); }
        });
    }

    setEnabled(readStore(), false);

})();

/*
 * Автообновление панели из GitHub.
 *
 * 1. Узнаёт последний коммит ветки (1 запрос к api.github.com).
 * 2. Если он новее установленного, берёт список файлов коммита и
 *    сравнивает их с локальными по git-хэшу (blob sha1).
 * 3. Скачивает только изменённые файлы по адресу с хэшем коммита,
 *    проверяет хэш каждого, и только потом записывает их на диск.
 *    При ошибке записи прежние файлы возвращаются обратно.
 *
 * Номера версий вести не нужно: достаточно сделать git push.
 * Удалённые из репозитория файлы на других ПК не удаляются.
 */
(function () {

    "use strict";

    var cfg = window.NX_UPDATE || {};
    var STATE_FILE = ".nx-update.json";
    var API = cfg.apiBase || "https://api.github.com";
    var RAW = cfg.rawBase || "https://raw.githubusercontent.com";

    /* эти файлы никогда не скачиваются */
    var IGNORE = [
        /^\.git/, /^\.github\//, /^tools\//, /\.md$/i, /^LICENSE/i,
        /^\.nx-update\.json$/, /^js\/update-config\.js$/
    ];

    function modules() {
        return {
            https: require("https"),
            url: require("url"),
            fs: require("fs"),
            path: require("path"),
            crypto: require("crypto")
        };
    }

    function rootDir(m) {
        if (cfg.root) { return cfg.root; }
        var p = decodeURI(window.__adobe_cep__.getSystemPath("extension"))
            .replace(/^file:\/\/\/(?=[a-zA-Z]:)/, "")
            .replace(/^file:\/\//, "");
        return m.path.normalize(p);
    }

    function enabled() { return !!(cfg.owner && cfg.repo); }

    /* ---------- сеть ---------- */

    /*
     * Если антивирус или прокси подменяет сертификаты HTTPS, встроенный Node
     * им не доверяет ("self-signed certificate in certificate chain").
     * Тогда скачиваем через системный curl: он берёт сертификаты Windows
     * и проверяет их как обычно, безопасность не снижается.
     */
    var useCurl = false;

    function isCertError(error) {
        var code = error && error.code ? String(error.code) : "";
        return /SELF_SIGNED|UNABLE_TO_VERIFY|UNABLE_TO_GET_ISSUER|CERT_UNTRUSTED/.test(code) ||
            /certificate/i.test(error && error.message ? error.message : "");
    }

    function curlGet(link) {

        return new Promise(function (resolve, reject) {

            var args = ["-sS", "-L", "--fail", "--max-time", "60",
                "-A", "Nx-Panel-Updater",
                "-H", "Accept: application/vnd.github+json",
                "-H", "Cache-Control: no-cache"];

            /* Windows: не требовать онлайн-проверки отзыва сертификата */
            if (process.platform === "win32") { args.push("--ssl-no-revoke"); }

            args.push(link);

            require("child_process").execFile(
                process.platform === "win32" ? "curl.exe" : "curl",
                args,
                { encoding: "buffer", maxBuffer: 64 * 1024 * 1024, windowsHide: true },
                function (error, stdout, stderr) {

                    if (error) {
                        var text = stderr && stderr.length ? stderr.toString("utf8").trim() : error.message;
                        var failure = new Error(error.code === "ENOENT"
                            ? "на ПК нет curl, обновите Windows или отключите проверку HTTPS в антивирусе"
                            : text);
                        var status = /error:?\s*(\d{3})/.exec(text);
                        if (status) { failure.status = parseInt(status[1], 10); }
                        reject(failure);
                        return;
                    }

                    resolve(stdout);

                }
            );

        });

    }

    function get(m, link, redirects) {

        if (useCurl) { return curlGet(link); }

        return nodeGet(m, link, redirects).catch(function (error) {
            if (!isCertError(error)) { throw error; }
            useCurl = true;
            return curlGet(link);
        });

    }

    function nodeGet(m, link, redirects) {

        return new Promise(function (resolve, reject) {

            var t = m.url.parse(link);

            var req = m.https.request({
                protocol: t.protocol,
                hostname: t.hostname,
                port: t.port,
                path: t.path,
                method: "GET",
                headers: {
                    "User-Agent": "Nx-Panel-Updater",
                    "Accept": "application/vnd.github+json, */*",
                    "Cache-Control": "no-cache"
                }
            }, function (res) {

                if (res.statusCode >= 300 && res.statusCode < 400 &&
                    res.headers.location && redirects < 5) {
                    res.resume();
                    get(m, m.url.resolve(link, res.headers.location), redirects + 1)
                        .then(resolve, reject);
                    return;
                }

                var chunks = [];
                res.on("data", function (c) { chunks.push(c); });
                res.on("end", function () {
                    if (res.statusCode !== 200) {
                        var err = new Error("HTTP " + res.statusCode);
                        err.status = res.statusCode;
                        reject(err);
                        return;
                    }
                    resolve(Buffer.concat(chunks));
                });

            });

            req.setTimeout(30000, function () {
                req.abort();
                reject(new Error("нет ответа, проверьте интернет"));
            });
            req.on("error", reject);
            req.end();

        });

    }

    function getJson(m, link) {
        return get(m, link, 0).then(function (buf) {
            return JSON.parse(buf.toString("utf8"));
        });
    }

    /* ---------- файлы ---------- */

    function blobSha(m, buf) {
        return m.crypto.createHash("sha1")
            .update("blob " + buf.length + "\0")
            .update(buf)
            .digest("hex");
    }

    function readState(m, root) {
        try {
            return JSON.parse(m.fs.readFileSync(m.path.join(root, STATE_FILE), "utf8"));
        } catch (e) {
            return null;
        }
    }

    function writeState(m, root, state) {
        m.fs.writeFileSync(m.path.join(root, STATE_FILE), JSON.stringify(state), "utf8");
    }

    function ignored(path) {
        for (var i = 0; i < IGNORE.length; i++) {
            if (IGNORE[i].test(path)) { return true; }
        }
        return false;
    }

    /* путь из репозитория не должен выходить за папку расширения */
    function safeTarget(m, root, rel) {
        if (!rel || /(^|\/)\.\.(\/|$)/.test(rel) || /^[\/\\]/.test(rel) || /^[a-zA-Z]:/.test(rel)) {
            return null;
        }
        var target = m.path.normalize(m.path.join(root, rel));
        return target.indexOf(m.path.normalize(root + m.path.sep)) === 0 ? target : null;
    }

    function encodePath(rel) {
        return rel.split("/").map(encodeURIComponent).join("/");
    }

    function localChanged(m, root, entry) {
        var target = safeTarget(m, root, entry.path);
        if (!target) { return false; }
        try {
            return blobSha(m, m.fs.readFileSync(target)) !== entry.sha;
        } catch (e) {
            return true;
        }
    }

    function install(m, root, files) {

        var done = [], i, f;

        try {
            for (i = 0; i < files.length; i++) {
                f = files[i];
                var old = null;
                try { old = m.fs.readFileSync(f.target); } catch (e) {}
                m.fs.mkdirSync(m.path.dirname(f.target), { recursive: true });
                m.fs.writeFileSync(f.target + ".nxnew", f.data);
                m.fs.renameSync(f.target + ".nxnew", f.target);
                done.push({ target: f.target, old: old });
            }
        } catch (error) {
            /* откат: возвращаем всё, что успели заменить */
            for (i = done.length - 1; i >= 0; i--) {
                try {
                    if (done[i].old) { m.fs.writeFileSync(done[i].target, done[i].old); }
                    else { m.fs.unlinkSync(done[i].target); }
                } catch (ignored) {}
            }
            try { m.fs.unlinkSync(f.target + ".nxnew"); } catch (ignored) {}
            throw error;
        }

    }

    /* ---------- главный сценарий ---------- */

    function run() {

        if (!enabled()) {
            return Promise.reject(new Error("не задан репозиторий (js/update-config.js)"));
        }

        var m, root, state, latest;

        try {
            m = modules();
            root = rootDir(m);
            state = readState(m, root);
        } catch (e) {
            return Promise.reject(new Error("обновление недоступно в этой сборке CEP"));
        }

        /* на ПК разработчика (папка с .git) панель не трогаем, чтобы не затереть правки */
        if (m.fs.existsSync(m.path.join(root, ".git"))) {
            return Promise.resolve({ status: "dev", commit: null, count: 0 });
        }

        var repo = cfg.owner + "/" + cfg.repo;

        return getJson(m, API + "/repos/" + repo + "/commits/" + encodeURIComponent(cfg.branch || "main"))
            .then(function (commit) {

                latest = commit.sha;

                if (state && state.commit === latest) {
                    return { status: "uptodate", commit: latest, count: 0 };
                }

                return getJson(m, API + "/repos/" + repo + "/git/trees/" +
                    commit.commit.tree.sha + "?recursive=1")
                    .then(function (tree) {

                        if (tree.truncated) { throw new Error("слишком большой репозиторий"); }

                        var need = tree.tree.filter(function (e) {
                            return e.type === "blob" && !ignored(e.path) && localChanged(m, root, e);
                        });

                        var files = [];

                        return need.reduce(function (chain, entry) {
                            return chain.then(function () {
                                var target = safeTarget(m, root, entry.path);
                                if (!target) { return null; }
                                return get(m, RAW + "/" + repo + "/" + latest + "/" +
                                    encodePath(entry.path), 0).then(function (data) {
                                    if (blobSha(m, data) !== entry.sha) {
                                        throw new Error("файл повреждён: " + entry.path);
                                    }
                                    files.push({ target: target, data: data });
                                });
                            });
                        }, Promise.resolve()).then(function () {

                            if (files.length) { install(m, root, files); }

                            writeState(m, root, { commit: latest, time: new Date().toISOString() });

                            return {
                                status: files.length ? "updated" : "uptodate",
                                commit: latest,
                                count: files.length
                            };

                        });

                    });

            });

    }

    function explain(error) {
        var text = error && error.message ? error.message : String(error);
        if (error && (error.code === "EACCES" || error.code === "EPERM")) {
            return "нет прав на запись в папку панели. Установите панель в " +
                "%APPDATA%\\Adobe\\CEP\\extensions";
        }
        if (/certificate|SSL/i.test(text)) {
            return "антивирус или прокси подменяет сертификат GitHub. Отключите проверку " +
                "HTTPS-трафика в антивирусе или добавьте After Effects в исключения";
        }
        if (error && error.status === 404) { return "репозиторий или ветка не найдены (репозиторий должен быть публичным)"; }
        if (error && error.status === 403) { return "лимит запросов GitHub, повторите позже"; }
        return text;
    }

    window.NxUpdate = { run: run, enabled: enabled, explain: explain, state: function () {
        try { var m = modules(); return readState(m, rootDir(m)); } catch (e) { return null; }
    } };

    /* ---------- интерфейс ---------- */

    var byId = function (id) { return document.getElementById(id); };
    var info = byId("updateInfo");
    var button = byId("updateCheck");
    var banner = byId("updateBanner");

    if (!info || !button) { return; }

    function shortState() {
        var s = window.NxUpdate.state();
        return s && s.commit ? "Версия " + s.commit.slice(0, 7) : "Версия не определена";
    }

    function showInfo(text) { info.textContent = text; }

    function showBanner(text, type) {
        if (!banner) { return; }
        banner.textContent = text;
        banner.className = "weather-status update-banner " + (type || "is-done");
        banner.style.display = "";
    }

    var busy = false;

    /* сообщаем заставке, что проверка закончилась */
    function announce() {
        window.NxUpdateDone = true;
        try { document.dispatchEvent(new Event("nx-update-done")); } catch (ignored) {}
    }

    function check(manual) {

        if (busy) { return Promise.resolve(); }

        if (!enabled()) {
            showInfo(manual ? "Укажите репозиторий в js/update-config.js" : shortState());
            return;
        }

        busy = true;
        button.disabled = true;
        showInfo("Проверяю обновления…");

        return run().then(function (result) {
            busy = false;
            button.disabled = false;
            if (result.status === "dev") {
                showInfo("Режим разработки (git): автообновление отключено");
            } else if (result.status === "updated") {
                showInfo(shortState() + " · обновлено");
                showBanner("Панель обновлена (файлов: " + result.count +
                    "). Закройте и снова откройте панель.");
            } else {
                showInfo(shortState() + " · последняя");
            }
        }).catch(function (error) {
            busy = false;
            button.disabled = false;
            showInfo(shortState());
            if (manual) { showBanner("Обновление не удалось: " + explain(error), "is-error"); }
        }).then(announce);

    }

    showInfo(shortState());

    button.addEventListener("click", function () { check(true); });

    if (banner) {
        banner.addEventListener("click", function () { banner.style.display = "none"; });
    }

    if (enabled() && cfg.auto !== false) {
        check(false);
    } else {
        announce();
    }

})();

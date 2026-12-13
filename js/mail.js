/* Обратная связь: письмо через Google Apps Script */
(function () {

    "use strict";

    var byId = function (id) { return document.getElementById(id); };

    var openButton = byId("mailButton");
    var box = byId("mailBox");
    var nameInput = byId("mailName");
    var textInput = byId("mailText");
    var sendButton = byId("mailSendButton");
    var statusEl = byId("mailStatus");

    var NAME_KEY = "nx.mailName";

    try {
        nameInput.value = window.localStorage.getItem(NAME_KEY) || "";
    } catch (ignored) {}

    function setStatus(text, type) {
        statusEl.textContent = text;
        statusEl.className = "weather-status" + (type ? " " + type : "");
        statusEl.style.display = text ? "" : "none";
    }

    /*
     * Google отвечает перенаправлением (302): письмо уже
     * обработано, по новому адресу лежит только ответ.
     */
    function request(url, body, redirects) {

        return new Promise(function (resolve, reject) {

            var https = require("https");
            var target = require("url").parse(url);

            var options = {
                protocol: target.protocol,
                hostname: target.hostname,
                path: target.path,
                method: body ? "POST" : "GET",
                headers: body ? {
                    "Content-Type": "application/json; charset=utf-8",
                    "Content-Length": Buffer.byteLength(body, "utf8")
                } : {}
            };

            var req = https.request(options, function (res) {

                var chunks = [];

                if (
                    res.statusCode >= 300 && res.statusCode < 400 &&
                    res.headers.location && redirects < 5
                ) {
                    res.resume();
                    request(res.headers.location, null, redirects + 1)
                        .then(resolve, reject);
                    return;
                }

                res.on("data", function (chunk) { chunks.push(chunk); });

                res.on("end", function () {

                    var answer;

                    try {
                        answer = JSON.parse(Buffer.concat(chunks).toString("utf8"));
                    } catch (e) {
                        reject(new Error(
                            "неверный ответ. Проверьте URL и доступ «Все» в Google-скрипте."
                        ));
                        return;
                    }

                    if (answer.ok) { resolve(); }
                    else { reject(new Error(answer.error || "письмо не отправлено")); }

                });

            });

            req.setTimeout(30000, function () {
                req.abort();
                reject(new Error("нет ответа, проверьте интернет."));
            });

            req.on("error", reject);

            if (body) { req.write(body, "utf8"); }

            req.end();

        });

    }

    function send() {

        var name = nameInput.value.trim();
        var text = textInput.value.trim();
        var url = (window.NX_MAIL_URL || "").trim();

        if (!name) { setStatus("Введите имя.", "is-error"); return; }

        if (!text) { setStatus("Введите сообщение.", "is-error"); return; }

        if (url.indexOf("https://") !== 0) {
            setStatus("Не задан URL в файле js/mail-config.js.", "is-error");
            return;
        }

        try {
            window.localStorage.setItem(NAME_KEY, name);
        } catch (ignored) {}

        sendButton.disabled = true;
        setStatus("Отправляю…", "");

        request(url, JSON.stringify({ name: name, text: text }), 0)
            .then(function () {
                sendButton.disabled = false;
                textInput.value = "";
                setStatus("Сообщение отправлено.", "is-done");
            })
            .catch(function (error) {
                sendButton.disabled = false;
                setStatus("Ошибка: " + error.message, "is-error");
            });

    }

    openButton.addEventListener("click", function () {
        var opening = box.style.display === "none";
        box.style.display = opening ? "" : "none";
        if (opening) {
            setStatus("", "");
            (nameInput.value ? textInput : nameInput).focus();
        }
    });

    sendButton.addEventListener("click", send);

})();

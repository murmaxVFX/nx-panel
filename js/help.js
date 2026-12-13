/* Руководство пользователя: иконка «?» левее кнопки темы */
(function () {

    "use strict";

    var byId = function (id) { return document.getElementById(id); };

    var button = byId("helpButton");
    var box = byId("helpBox");

    button.addEventListener("click", function () {
        var opening = box.style.display === "none";
        box.style.display = opening ? "" : "none";
        if (opening) {
            byId("themeBox").style.display = "none";
            byId("mailBox").style.display = "none";
        }
    });

    /* при открытии темы или письма руководство закрывается */
    ["themeButton", "mailButton"].forEach(function (id) {
        byId(id).addEventListener("click", function () {
            box.style.display = "none";
        });
    });

})();

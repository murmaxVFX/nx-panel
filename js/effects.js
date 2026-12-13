/* Анимации панели: скользящая плашка вкладок и эффект логотипа */
(function () {

    "use strict";

    var tabsEl = document.querySelector(".tabs");
    var indicator = tabsEl ? tabsEl.querySelector(".tab-indicator") : null;
    var content = document.querySelector(".content");
    var tabs = tabsEl ? Array.prototype.slice.call(tabsEl.querySelectorAll(".tab")) : [];
    var lastIndex = -1;

    /*
     * Плашка двигается через left/right: у передней кромки короткая
     * задержка, у задней длинная, поэтому при переходе она «растягивается».
     */
    function place(animate) {

        if (!indicator) { return; }

        var active = tabsEl.querySelector(".tab.active");
        if (!active) { return; }

        var index = tabs.indexOf(active);
        var left = active.offsetLeft;
        var right = tabsEl.clientWidth - (left + active.offsetWidth);

        indicator.classList.remove("go-left", "go-right", "no-anim");

        if (!animate || lastIndex < 0) {
            indicator.classList.add("no-anim");
        } else if (index > lastIndex) {
            indicator.classList.add("go-right");
        } else if (index < lastIndex) {
            indicator.classList.add("go-left");
        }

        indicator.style.top = active.offsetTop + "px";
        indicator.style.height = active.offsetHeight + "px";
        indicator.style.left = left + "px";
        indicator.style.right = right + "px";

        if (content && lastIndex >= 0 && index !== lastIndex) {
            content.style.setProperty("--tab-shift", (index > lastIndex ? 14 : -14) + "px");
        }

        if (indicator.classList.contains("no-anim")) {
            void indicator.offsetWidth;
            indicator.classList.remove("no-anim");
        }

        lastIndex = index;

    }

    if (indicator) {

        place(false);

        if (typeof MutationObserver !== "undefined") {
            new MutationObserver(function (records) {
                for (var i = 0; i < records.length; i++) {
                    if (records[i].target.classList.contains("tab")) {
                        var active = tabsEl.querySelector(".tab.active");
                        if (active && tabs.indexOf(active) !== lastIndex) { place(true); }
                        return;
                    }
                }
            }).observe(tabsEl, { attributes: true, attributeFilter: ["class"], subtree: true });
        }

        window.addEventListener("resize", function () {
            var keep = lastIndex;
            lastIndex = -1;
            place(false);
            lastIndex = keep >= 0 ? tabs.indexOf(tabsEl.querySelector(".tab.active")) : lastIndex;
        });

        /* шрифты могут поменять ширину вкладок после загрузки */
        window.addEventListener("load", function () {
            var keep = lastIndex;
            lastIndex = -1;
            place(false);
            lastIndex = keep;
        });

    }

    /* логотип: «прыжок» по клику */
    var logo = document.getElementById("logoButton");

    if (logo) {
        logo.addEventListener("click", function () {
            logo.classList.remove("is-pop");
            void logo.offsetWidth;
            logo.classList.add("is-pop");
        });
        logo.addEventListener("animationend", function (event) {
            if (event.animationName === "logoPop") { logo.classList.remove("is-pop"); }
        });
    }

})();

/* Manual do sistema: leitor (escala das lâminas, ir para, exportar PDF). Um só manual, o mesmo para todos os perfis. */
(function () {
  "use strict";
  var q = new URLSearchParams(location.search), root = document.documentElement;
  var embedded = false; try { embedded = window.parent !== window; } catch (e) { embedded = true; }
  if (embedded) root.classList.add("is-embedded");

  /* sem servidor ("demonstração") o manual traz as lâminas de teste; com servidor elas saem */
  if (q.get("modo") === "real") {
    Array.prototype.forEach.call(document.querySelectorAll("[data-demo]"), function (n) { n.parentNode.removeChild(n); });
  }
  Array.prototype.forEach.call(document.querySelectorAll("optgroup"), function (g) { if (!g.children.length) g.parentNode.removeChild(g); });

  var frames = Array.prototype.slice.call(document.querySelectorAll(".mn-frame"));
  function fit() {
    frames.forEach(function (f) {
      var s = f.clientWidth / 1920; if (!s) return;
      f.style.setProperty("--s", String(s));
      f.style.height = (1080 * s) + "px";
    });
  }
  fit();
  if (window.ResizeObserver) new ResizeObserver(fit).observe(document.getElementById("mn-list")); else window.addEventListener("resize", fit);
  window.addEventListener("beforeprint", function () { frames.forEach(function (f) { f.style.height = ""; }); });
  window.addEventListener("afterprint", fit);

  var go = document.getElementById("mn-go");
  go.addEventListener("change", function () {
    var sec = document.getElementById(go.value), f = sec && sec.parentNode; if (!f) return;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var bar = document.querySelector(".mn-bar"), top = f.getBoundingClientRect().top + window.pageYOffset - (bar ? bar.offsetHeight : 0) - 12;
    window.scrollTo({ top: Math.max(0, top), behavior: reduce ? "auto" : "smooth" });  /* só dentro do manual: não rola a página de fora */
  });

  function printNow() { window.focus(); window.print(); }
  document.getElementById("mn-print").addEventListener("click", printNow);
  if (q.get("imprimir")) {
    var imgs = Array.prototype.slice.call(document.images), left = imgs.filter(function (i) { return !i.complete; }).length;
    if (!left) setTimeout(printNow, 200);
    else imgs.forEach(function (i) { if (!i.complete) i.addEventListener("load", function () { if (--left === 0) setTimeout(printNow, 200); }), i.addEventListener("error", function () { if (--left === 0) setTimeout(printNow, 200); }); });
  }

  /* dentro da Área médica: leitura e rolagem contam como atividade (evita sair por inatividade) */
  if (embedded) {
    var last = 0;
    function ping() { var n = Date.now(); if (n - last < 5000) return; last = n; try { window.parent.document.dispatchEvent(new Event("pointerdown")); } catch (e) { } }
    ["scroll", "wheel", "pointerdown", "keydown", "touchstart"].forEach(function (ev) { window.addEventListener(ev, ping, { passive: true }); });
  }
})();

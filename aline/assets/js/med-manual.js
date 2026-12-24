/* Área médica · Manual do sistema.
   Um só manual (assets/manual/manual.html), o mesmo para todos os perfis: ao atualizar o arquivo, todos veem a versão nova. */
(function () {
  "use strict";
  var Med = window.Med, h = Med.h, icon = Med.icon;
  var src = (document.currentScript && document.currentScript.src) || "";
  var ver = (src.match(/[?&]v=([\w.-]+)/) || [])[1] || String(Date.now());

  Med.views.manual = function () {
    var url = "assets/manual/manual.html?v=" + ver + "&modo=" + (Med.A.mode === "demo" ? "demo" : "real");
    var frame = h("iframe", { class: "m-manual__frame", src: url, title: "Manual do sistema" });
    function exportPdf() {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); }
      catch (e) { window.open(url + "&imprimir=1", "_blank", "noopener"); }
    }
    var head = Med.pageHead("Manual do sistema", "Telas e funções do site, da Área do paciente e da Área médica. É o mesmo manual para todos os perfis.", [
      Med.btn("Exportar PDF", { cls: "m-btn--primary", icon: "printer", onclick: exportPdf }),
      Med.btn("Abrir em tela cheia", { icon: "external", onclick: function () { window.open(url, "_blank", "noopener"); } })
    ]);
    var note = h("p", { class: "m-note" }, icon("info"), "Para salvar o arquivo, clique em Exportar PDF e, na janela de impressão, escolha “Salvar como PDF” no destino.");
    return h("div", { class: "m-stack" }, head, note, h("div", { class: "m-manual" }, frame));
  };
})();

(function () {
  "use strict";

  var THEME_KEY = "hp-theme";
  var ROT_KEY = "hp-rot";

  /* ------------------------------------------------------------------ */
  /* Tema:_matrix_ (escuro) / claro                                      */
  /* ------------------------------------------------------------------ */

  // O Homepage le `theme:` do settings.yaml e escreve dark|light no <html>.
  // Como queremos um botao, passamos a controlar a classe nós mesmos,
  // persistindo a escolha em localStorage.
  function themeSalvo() {
    try {
      var t = localStorage.getItem(THEME_KEY);
      return t === "light" || t === "dark" ? t : null;
    } catch (e) {
      return null;
    }
  }

  function aplicarTema(t) {
    var html = document.documentElement;
    // remove só as classes de tema; `theme-indigo` (paleta) fica intacta
    html.classList.remove("dark", "light", "scheme-dark", "scheme-light");
    if (t === "light") {
      html.classList.add("light", "scheme-light");
    } else {
      html.classList.add("dark", "scheme-dark");
    }
    html.setAttribute("data-hp-theme", t);
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch (e) {}
    atualizarIconeTema();
  }

  function temaAtual() {
    return document.documentElement.classList.contains("light") ? "light" : "dark";
  }

  var ICONE_CLARO =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle cx="12" cy="12" r="4"/>' +
    '<path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';

  var ICONE_ESCURO =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

  function atualizarIconeTema() {
    var btn = document.getElementById("hp-theme-toggle");
    if (!btn) return;
    var escuro = temaAtual() === "dark";
    // mostra sempre o destino do clique
    btn.innerHTML = escuro ? ICONE_CLARO : ICONE_ESCURO;
    btn.title = escuro ? "Tema claro" : "Tema escuro";
    btn.setAttribute("aria-label", btn.title);
    btn.setAttribute("aria-pressed", String(escuro));
  }

  function montarToggleTema() {
    if (document.getElementById("hp-theme-toggle")) return;
    var btn = document.createElement("button");
    btn.id = "hp-theme-toggle";
    btn.type = "button";
    btn.addEventListener("click", function () {
      aplicarTema(temaAtual() === "dark" ? "light" : "dark");
    });
    document.body.appendChild(btn);
    atualizarIconeTema();
  }

  // O React do Homepage pode reescrever a classe do <html> a cada render.
  // Reaplicamos a escolha do usuário quando isso acontecer.
  function vigiarTema() {
    var html = document.documentElement;
    var aplicando = false;
    new MutationObserver(function () {
      if (aplicando) return;
      var salvo = themeSalvo();
      if (!salvo) return;
      if (html.classList.contains(salvo) && !html.classList.contains(salvo === "dark" ? "light" : "dark")) return;
      aplicando = true;
      aplicarTema(salvo);
      aplicando = false;
    }).observe(html, { attributes: true, attributeFilter: ["class"] });
  }

  /* ------------------------------------------------------------------ */
  /* Botão "voltar ao topo" (mantido)                                     */
  /* ------------------------------------------------------------------ */

  function montarTopo() {
    if (document.getElementById("hp-top")) return;
    var b = document.createElement("button");
    b.id = "hp-top";
    b.type = "button";
    b.setAttribute("aria-label", "Voltar ao topo");
    b.title = "Voltar ao topo";
    b.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>';
    b.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    document.body.appendChild(b);

    var onScroll = function () {
      if (window.scrollY > 240) b.classList.add("show");
      else b.classList.remove("show");
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ------------------------------------------------------------------ */
  /* Rotação / espelhamento (mantido)                                    */
  /* ------------------------------------------------------------------ */

  function montarRotacao() {
    if (document.getElementById("hp-rot-toggle")) return;

    var btn = document.createElement("button");
    btn.id = "hp-rot-toggle";
    btn.type = "button";
    btn.setAttribute("aria-label", "Opções de rotação/espelhamento");
    btn.title = "Rotação/Espelhamento";
    btn.textContent = "Rotação";
    document.body.appendChild(btn);

    var menu = document.createElement("div");
    menu.id = "hp-rot-menu";
    menu.style.display = "none";
    menu.style.position = "fixed";
    menu.style.bottom = "120px";
    menu.style.right = "20px";
    menu.style.zIndex = "1000";
    menu.style.padding = "8px";
    menu.style.fontSize = "12px";
    // cor/fundo/borda vêm do custom.css (para acompanhar o tema)
    menu.innerHTML =
      '<div class="hp-rot-titulo">Rotação/Espelhamento</div>' +
      '<button class="hp-rot-opt" data-action="reset">Normal</button>' +
      '<button class="hp-rot-opt" data-action="rotate180">Girar 180°</button>' +
      '<button class="hp-rot-opt" data-action="flip">Espelhar (Horizontal)</button>' +
      '<button class="hp-rot-opt" data-action="flip180">Espelhar + 180°</button>';
    document.body.appendChild(menu);

    btn.addEventListener("click", function () {
      menu.style.display = menu.style.display === "none" ? "block" : "none";
    });

    function aplicarRot(cls) {
      document.body.classList.remove("rotate-180", "flip-h");
      if (cls) document.body.classList.add(cls);
      try {
        localStorage.setItem(ROT_KEY, cls || "");
      } catch (e) {}
      menu.style.display = "none";
    }

    menu.querySelectorAll(".hp-rot-opt").forEach(function (el) {
      el.style.display = "block";
      el.style.width = "100%";
      el.style.textAlign = "left";
      el.style.padding = "4px 6px";
      el.style.borderRadius = "4px";
      el.style.marginBottom = "2px";
      el.style.cursor = "pointer";
      el.style.background = "transparent";
      el.style.border = "0";
      el.style.font = "inherit";
      el.style.color = "inherit";
      el.addEventListener("click", function () {
        var act = this.dataset.action;
        if (act === "reset") aplicarRot("");
        if (act === "rotate180") aplicarRot("rotate-180");
        if (act === "flip") aplicarRot("flip-h");
        if (act === "flip180") aplicarRot("rotate-180 flip-h");
      });
    });

    try {
      var salvo = localStorage.getItem(ROT_KEY) || "";
      if (salvo) aplicarRot(salvo);
    } catch (e) {}
  }

  /* ------------------------------------------------------------------ */
  /* Marcação dos grupos p/ layout responsivo (custom.css)                */
  /* ------------------------------------------------------------------ */
  /* Identifica as seções de grupo pelo h2 e marca com data-hp-group, mas
     SOMENTE quando a seção é filha direta do contêiner flex-wrap dos grupos
     (evita encolher blocos aninhados por engano). Roda via observer porque
     os grupos renderizam após o fetch inicial. */
  function marcarGrupos() {
    try {
      var h2s = document.querySelectorAll("h2.service-group-name");
      if (!h2s.length) return false;
      var ok = 0;
      h2s.forEach(function (h) {
        var nome = (h.textContent || "").trim().toLowerCase()
          .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        // Sobe até o filho direto do contêiner dos grupos: o ancestral cujo
        // pai contém 2+ títulos de grupo (evita taguear wrappers internos).
        var el = h, section = null;
        for (var i = 0; i < 6 && el; i++) {
          el = el.parentElement;
          if (!el || el === document.body) break;
          var par = el.parentElement;
          if (!par) break;
          var sibs = par.querySelectorAll("h2.service-group-name");
          if (sibs.length > 1 && el.querySelector("li.service")) {
            var cs = window.getComputedStyle(par);
            if (cs.display.indexOf("flex") === 0) {
              section = el;
            }
            break;
          }
        }
        if (section && !section.hasAttribute("data-hp-group")) {
          section.setAttribute("data-hp-group", nome);
          // Marca o contêiner pai uma vez (p/ o CSS aparar margens).
          try {
            if (!section.parentElement.hasAttribute("data-hp-groups")) {
              section.parentElement.setAttribute("data-hp-groups", "");
            }
          } catch (e) {}
          ok++;
        }
      });
      return ok > 0;
    } catch (e) {
      return false;
    }
  }

  function vigiarGrupos() {
    marcarRodape();
    if (marcarGrupos()) return;
    try {
      var obs = new MutationObserver(function () {
        marcarRodape();
        if (marcarGrupos() && obs) {
          try { obs.disconnect(); } catch (e) {}
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
      setTimeout(function () { try { obs.disconnect(); } catch (e) {} }, 15000);
    } catch (e) {}
  }

  /* Rodapé informativo (versão): só ocupa espaço vertical; marcado para o
     CSS recolher em telas baixas. Idem para a linha de data do topo. */
  function marcarRodape() {
    try {
      var sc = document.querySelector(".w-full.h-full.overflow-auto");
      if (!sc || !sc.firstElementChild) return;
      var kids = sc.firstElementChild.children;
      if (!kids.length) return;
      var last = kids[kids.length - 1];
      if (last && last.tagName === "DIV" && !last.querySelector("h2")) {
        last.setAttribute("data-hp-footer", "");
      }
      // Linha de data ("9 de outubro de 2026 às ..."): elemento de texto
      // sem filhos cujo conteúdo casa com o padrão de data por extenso.
      var all = sc.firstElementChild.querySelectorAll("div,span,p");
      for (var i = 0; i < all.length; i++) {
        var t = (all[i].textContent || "").trim();
        if (all[i].children.length === 0 && /^\d{1,2} de [a-zç]+ de \d{4}/i.test(t)) {
          all[i].setAttribute("data-hp-date", "");
          break;
        }
      }
    } catch (e) {}
  }

  /* ------------------------------------------------------------------ */
  /* Métricas docker: cor por série e nível (custom.css)                  */
  /* ------------------------------------------------------------------ */
  /* Lê as células `div.service-container > div` (valor + rótulo), marca a
     série (cpu/mem/rx/tx, prefixos PT+EN) e, para CPU (única em % absoluta),
     o nível por threshold estilo Grafana + largura da barra. Idempotente;
     roda a cada 8s para acompanhar o refresh dos widgets. */
  function colorirStats() {
    try {
      var cells = document.querySelectorAll("div.service-container > div");
      cells.forEach(function (cell) {
        var lab = cell.querySelector(".font-bold");
        var labTxt = ((lab && lab.textContent) || "").toUpperCase()
          .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        var key = labTxt.indexOf("CPU") === 0 ? "cpu"
          : labTxt.indexOf("MEM") === 0 ? "mem"
          : labTxt.indexOf("RECE") === 0 ? "rx"
          : labTxt.indexOf("TRANSM") === 0 ? "tx" : "";
        if (key) {
          cell.setAttribute("data-hp-metrica", key);
        } else {
          cell.removeAttribute("data-hp-metrica");
        }
        var val = cell.querySelector(".font-thin");
        var m = val ? (val.textContent || "").match(/([\d]+(?:[.,]\d+)?)\s*%/) : null;
        if (key === "cpu" && m) {
          var pct = Math.max(0, Math.min(100, parseFloat(m[1].replace(",", "."))));
          cell.setAttribute("data-hp-nivel", pct >= 80 ? "critico" : pct >= 50 ? "alerta" : "ok");
          cell.style.setProperty("--hp-bar", pct + "%");
        } else {
          cell.removeAttribute("data-hp-nivel");
          cell.style.removeProperty("--hp-bar");
        }
      });
    } catch (e) {}
  }

  /* ------------------------------------------------------------------ */

  function init() {
    // aplica a escolha salva o quanto antes (minimiza o "flash" de tema)
    var salvo = themeSalvo();
    if (salvo) aplicarTema(salvo);

    // O Homepage 2.4.0 ignora `language:` do settings.yaml e sempre emite
    // lang="en". Corrigimos para casar com a configuração (pt-BR).
    if (document.documentElement.lang !== "pt-BR") {
      document.documentElement.lang = "pt-BR";
    }

    montarTopo();
    montarRotacao();
    montarToggleTema();
    vigiarTema();
    vigiarGrupos();
    colorirStats();
    try { setInterval(colorirStats, 8000); } catch (e) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

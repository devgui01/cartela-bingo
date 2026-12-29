/* Cartela Bingo — app 100% local (PWA). Sem servidor, sem conta, sem dados na nuvem.
 * Os dados ficam no aparelho (localStorage) e só mudam quando você toca na tela. */
(function () {
  "use strict";

  var STORAGE_KEY = "cartelaBingo.v1";
  var META = 6000;            // meta do ano: R$ 6.000
  var MIN_VALOR = 20;         // valor mínimo: R$ 20
  var MAX_VALOR = 800;        // valor máximo: R$ 800
  var TAMANHO = 5;            // 5 x 5 = 25 células

  // ---------- helpers ----------

  function el(id) { return document.getElementById(id); }

  function money(n) {
    return "R$ " + Number(n).toLocaleString("pt-BR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    });
  }

  function pad(n) { return n < 10 ? "0" + n : String(n); }

  function hojeISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function anoAtual() { return new Date().getFullYear(); }

  function uid() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  function embaralhar(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function formatarData(iso) {
    if (!iso) return "";
    var p = iso.split("-");
    if (p.length !== 3) return iso;
    return p[2] + "/" + p[1] + "/" + p[0];
  }

  function formatarDataCurta(iso) {
    if (!iso) return "";
    var p = iso.split("-");
    if (p.length !== 3) return iso;
    return p[2] + "/" + p[1];
  }

  function somar(lista) {
    return lista.reduce(function (s, m) { return s + m.valor; }, 0);
  }

  // ---------- cartela ----------

  // 25 valores únicos entre R$ 20 e R$ 800, com bastante variação:
  // 10 baixos, 10 médios e 5 altos.
  function gerarCartela() {
    var faixas = [
      { min: MIN_VALOR, max: 250, qtd: 10 },
      { min: 251, max: 600, qtd: 10 },
      { min: 601, max: MAX_VALOR, qtd: 5 }
    ];
    var escolhidos = [];
    var usados = {};

    faixas.forEach(function (f) {
      var candidatos = [];
      for (var v = f.min; v <= f.max; v++) candidatos.push(v);
      embaralhar(candidatos);

      for (var i = 0; i < f.qtd && i < candidatos.length; i++) {
        if (!usados[candidatos[i]]) {
          usados[candidatos[i]] = true;
          escolhidos.push(candidatos[i]);
        }
      }
    });

    // fallback (só se algo falhar): completa com valores dentro da faixa, sem repetir
    var tentativas = 0;
    while (escolhidos.length < TAMANHO * TAMANHO && tentativas < 10000) {
      tentativas++;
      var v = MIN_VALOR + Math.floor(Math.random() * (MAX_VALOR - MIN_VALOR + 1));
      if (!usados[v]) {
        usados[v] = true;
        escolhidos.push(v);
      }
    }

    if (escolhidos.length < 25) {
      // último recurso: repete (nunca deveria acontecer)
      while (escolhidos.length < 25) escolhidos.push(MIN_VALOR);
    }

    return embaralhar(escolhidos.slice(0, 25));
  }

  // ---------- estado ----------

  function estadoValido(e) {
    if (!e || !Array.isArray(e.cartela) || e.cartela.length !== 25) return false;
    if (new Set(e.cartela).size !== 25) return false;
    for (var i = 0; i < e.cartela.length; i++) {
      var v = e.cartela[i];
      if (typeof v !== "number" || !isFinite(v)) return false;
      if (v < MIN_VALOR || v > MAX_VALOR) return false;
    }
    if (!Array.isArray(e.marcacoes)) return false;
    for (var j = 0; j < e.marcacoes.length; j++) {
      var m = e.marcacoes[j];
      if (!m || typeof m.valor !== "number" || !isFinite(m.valor)) return false;
      if (m.valor < MIN_VALOR || m.valor > MAX_VALOR) return false;
      if (typeof m.data !== "string" || m.data.length !== 10) return false;
    }
    return true;
  }

  function novoEstado() {
    return {
      version: 1,
      ano: anoAtual(),
      cartela: gerarCartela(),
      marcacoes: []
    };
  }

  function salvarEstadoObj(obj) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
      return true;
    } catch (err) {
      return false;
    }
  }

  // Lê o estado salvo. Se estiver corrompido ou fora das regras (valores
  // fora de R$ 20..800, cartela com repetidos etc.), começa um estado novo
  // e grava já no aparelho — assim o problema não se repete a cada reload.
  function carregarEstado() {
    try {
      var bruto = window.localStorage.getItem(STORAGE_KEY);
      if (!bruto) {
        var novoVazio = novoEstado();
        salvarEstadoObj(novoVazio);
        return novoVazio;
      }

      var dados = JSON.parse(bruto);
      var cartelaOk = Array.isArray(dados && dados.cartela) && dados.cartela.length === 25 &&
                      new Set(dados.cartela).size === 25;

      if (cartelaOk) {
        for (var i = 0; i < dados.cartela.length; i++) {
          var v = dados.cartela[i];
          if (typeof v !== "number" || !isFinite(v) || v < MIN_VALOR || v > MAX_VALOR) {
            cartelaOk = false;
            break;
          }
        }
      }

      if (!cartelaOk) {
        var novoEstadoInvalido = novoEstado();
        salvarEstadoObj(novoEstadoInvalido);
        return novoEstadoInvalido;
      }

      // cartela válida: mantém-a; remove só marcações fora da faixa
      if (!Array.isArray(dados.marcacoes)) dados.marcacoes = [];
      dados.marcacoes = dados.marcacoes.filter(function (m) {
        return m && typeof m.valor === "number" && isFinite(m.valor) &&
               m.valor >= MIN_VALOR && m.valor <= MAX_VALOR &&
               typeof m.data === "string" && m.data.length === 10;
      });

      if (typeof dados.ano !== "number") dados.ano = anoAtual();
      return dados;
    } catch (err) {
      var novoEstadoCorrompido = novoEstado();
      salvarEstadoObj(novoEstadoCorrompido);
      return novoEstadoCorrompido;
    }
  }

  var estado = carregarEstado();

  function salvarEstado() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(estado));
    } catch (err) {
      toast("Não foi possível salvar automaticamente. Baixe um backup.");
    }
  }

  // ---------- cálculos ----------

  function somarTudo() { return somar(estado.marcacoes); }

  function somaDoDia(dataISO) {
    return somar(estado.marcacoes.filter(function (m) { return m.data === dataISO; }));
  }

  function diasRestantesDoAno() {
    var hoje = new Date();
    var fim = new Date(hoje.getFullYear(), 11, 31, 23, 59, 59);
    return Math.max(0, Math.ceil((fim.getTime() - hoje.getTime()) / 86400000));
  }

  // ---------- render ----------

  var gridEl = null;
  var toastTimer = null;
  var overlayEl = el("overlay");

  function marcasPorValor() {
    var mapa = {};
    estado.marcacoes.forEach(function (m) { mapa[m.valor] = m; });
    return mapa;
  }

  function linhasCompletas() {
    var marcadas = marcasPorValor();
    var linhas = [];

    for (var r = 0; r < TAMANHO; r++) {
      var linha = estado.cartela.slice(r * TAMANHO, r * TAMANHO + TAMANHO);
      if (linha.every(function (v) { return marcadas[v]; })) {
        linhas.push({ tipo: "linha " + (r + 1), valores: linha });
      }
    }

    for (var c = 0; c < TAMANHO; c++) {
      var coluna = [];
      for (var i = 0; i < TAMANHO; i++) coluna.push(estado.cartela[i * TAMANHO + c]);
      if (coluna.every(function (v) { return marcadas[v]; })) {
        linhas.push({ tipo: "coluna " + (c + 1), valores: coluna });
      }
    }

    var d1 = [], d2 = [];
    for (var k = 0; k < TAMANHO; k++) {
      d1.push(estado.cartela[k * TAMANHO + k]);
      d2.push(estado.cartela[k * TAMANHO + (TAMANHO - 1 - k)]);
    }
    if (d1.every(function (v) { return marcadas[v]; })) linhas.push({ tipo: "diagonal", valores: d1 });
    if (d2.every(function (v) { return marcadas[v]; })) linhas.push({ tipo: "diagonal", valores: d2 });

    return linhas;
  }

  function render() {
    var total = somarTudo();
    var pct = Math.min(100, Math.round((total / META) * 100));
    var marcadas = marcasPorValor();
    var linhas = linhasCompletas();

    el("totalValue").textContent = money(total);
    el("remainingValue").textContent = money(Math.max(0, META - total));
    el("percentText").textContent = pct + "% da meta";

    var bar = el("bar");
    bar.setAttribute("aria-valuenow", String(pct));
    el("barFill").style.width = pct + "%";
    el("barFill").classList.toggle("done", total >= META);

    var dias = diasRestantesDoAno();
    el("daysLeft").textContent = String(dias);
    el("dailyNeed").textContent = dias > 0 ? money(Math.ceil((META - total) / dias)) : "—";

    el("cardPill").textContent = estado.marcacoes.length + " de 25 marcadas";

    // grade
    gridEl.innerHTML = "";
    estado.cartela.forEach(function (valor) {
      var m = marcadas[valor];
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cell" + (m ? " marked" : "");
      btn.setAttribute("aria-pressed", m ? "true" : "false");
      btn.setAttribute(
        "aria-label",
        "Valor " + money(valor) + (m ? ", marcado em " + formatarData(m.data) : ", não marcado")
      );

      var spanValor = document.createElement("span");
      spanValor.className = "value";
      spanValor.textContent = money(valor);
      btn.appendChild(spanValor);

      if (m) {
        var spanData = document.createElement("span");
        spanData.className = "date";
        spanData.textContent = formatarDataCurta(m.data);
        btn.appendChild(spanData);
      }

      btn.addEventListener("click", function () { toggleCelula(valor); });
      gridEl.appendChild(btn);
    });

    // destaque de linhas completas
    var valsLinha = {};
    linhas.forEach(function (l) { l.valores.forEach(function (v) { valsLinha[v] = true; }); });
    Array.prototype.forEach.call(gridEl.children, function (celula, idx) {
      celula.classList.toggle("line", !!valsLinha[estado.cartela[idx]]);
    });

    // linhas e hoje
    el("linhasInfo").textContent = linhas.length
      ? "Linha completa: " + linhas.map(function (l) { return l.tipo; }).join(", ") + "."
      : "Nenhuma linha completa ainda. Complete 5 na horizontal, vertical ou diagonal.";

    var hoje = hojeISO();
    var qtdHoje = estado.marcacoes.filter(function (m) { return m.data === hoje; }).length;
    el("todayInfo").textContent = qtdHoje > 0
      ? "Hoje (" + formatarData(hoje) + "): " + qtdHoje + " valor(es) marcado(s), " +
        money(somaDoDia(hoje)) + "."
      : "Hoje (" + formatarData(hoje) + "): nada marcado ainda.";

    // histórico agrupado por dia (mais recente primeiro)
    var lista = el("historyList");
    lista.innerHTML = "";
    el("historyEmpty").style.display = estado.marcacoes.length ? "none" : "block";
    el("historyPill").textContent =
      estado.marcacoes.length + (estado.marcacoes.length === 1 ? " marcação" : " marcações");

    var porDia = {};
    estado.marcacoes.forEach(function (m) {
      if (!porDia[m.data]) porDia[m.data] = [];
      porDia[m.data].push(m);
    });

    Object.keys(porDia).sort().reverse().forEach(function (dia) {
      var itens = porDia[dia].slice().sort(function (a, b) { return a.valor - b.valor; });

      var cabe = document.createElement("li");
      cabe.className = "day-head";

      var spanDia = document.createElement("span");
      spanDia.className = "hist-day";
      spanDia.textContent = formatarData(dia);

      var spanTotal = document.createElement("span");
      spanTotal.className = "hist-day-total";
      spanTotal.textContent = "Dia: " + money(somar(itens));

      cabe.appendChild(spanDia);
      cabe.appendChild(spanTotal);
      lista.appendChild(cabe);

      itens.forEach(function (m) {
        var li = document.createElement("li");

        var spanV = document.createElement("span");
        spanV.className = "hist-value";
        spanV.textContent = money(m.valor);

        var spanX = document.createElement("button");
        spanX.type = "button";
        spanX.className = "hist-clear";
        spanX.setAttribute("aria-label", "Remover marcação de " + money(m.valor) + " em " + formatarData(dia));
        spanX.textContent = "✕";
        spanX.addEventListener("click", function () { removerMarcacao(m.id); });

        li.appendChild(spanV);
        li.appendChild(spanX);
        lista.appendChild(li);
      });
    });

    // meta batida
    if (total >= META && !estado.metaBatida) {
      estado.metaBatida = true;
      salvarEstado();
      abrirOverlay("Meta batida!", "Você somou " + money(total) + " e bateu a meta de R$ 6.000 do ano.");
    }

    // ano mudou avisa
    var aviso = el("avisoAno");
    if (aviso) {
      aviso.hidden = estado.ano === anoAtual();
      if (!aviso.hidden) {
        aviso.textContent = "Estes dados são de " + estado.ano + ". Para começar o ano de " +
          anoAtual() + ", use “Apagar tudo” (a cartela e o histórico são apagados).";
      }
    }
  }

  // ---------- ações ----------

  function toggleCelula(valor) {
    var hoje = hojeISO();
    var existente = estado.marcacoes.filter(function (m) {
      return m.valor === valor && m.data === hoje;
    })[0];

    if (existente) {
      removerMarcacao(existente.id);
      toast("Valor " + money(valor) + " desmarcado para hoje.");
      return;
    }

    estado.marcacoes.push({
      id: uid(),
      valor: valor,
      data: hoje,
      marcadoEm: new Date().toISOString()
    });

    var antes = linhasCompletas().length;
    salvarEstado();
    render();

    if (linhasCompletas().length > antes) toast("Linha completa! 🎉");
    else toast("Valor " + money(valor) + " marcado para hoje.");
  }

  function removerMarcacao(id) {
    estado.marcacoes = estado.marcacoes.filter(function (m) { return m.id !== id; });
    if (estado.marcacoes.length === 0) delete estado.metaBatida;
    salvarEstado();
    render();
    toast("Marcação removida.");
  }

  function sortearValor() {
    var marcados = {};
    estado.marcacoes.forEach(function (m) { marcados[m.valor] = true; });

    var livres = estado.cartela.filter(function (v) { return !marcados[v]; });
    if (livres.length === 0) {
      toast("Todos os valores da cartela já foram marcados.");
      return;
    }

    var valor = livres[Math.floor(Math.random() * livres.length)];
    toggleCelula(valor);
  }

  // ---------- overlay / toast ----------

  function abrirOverlay(titulo, texto) {
    el("overlayTitle").textContent = titulo;
    el("overlayText").textContent = texto;
    overlayEl.hidden = false;
    el("btnOverlayClose").focus();
  }

  function fecharOverlay() { overlayEl.hidden = true; }

  function toast(msg) {
    var t = el("toast");
    t.textContent = msg;
    t.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }

  // ---------- backup / restore / reset ----------

  function exportarBackup() {
    var copia = {
      app: "cartela-bingo",
      versao: 1,
      exportadoEm: new Date().toISOString(),
      estado: estado
    };
    var blob = new Blob([JSON.stringify(copia, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "cartela-bingo-backup-" + hojeISO() + ".json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast("Backup baixado.");
  }

  function importarBackup(arquivo) {
    var leitor = new FileReader();
    leitor.onload = function () {
      try {
        var brutoImport = JSON.parse(leitor.result);
        // aceita {"estado": {...}} (backup novo) ou o estado direto (backup antigo)
        var dados = brutoImport && brutoImport.estado ? brutoImport.estado : brutoImport;
        if (!dados || !Array.isArray(dados.cartela) || dados.cartela.length !== 25) throw new Error("formato");

        estado = dados;
        delete estado.metaBatida;
        salvarEstado();
        render();
        toast("Backup restaurado com sucesso.");
      } catch (err) {
        toast("Este arquivo não parece um backup válido.");
      }
    };
    leitor.onerror = function () { toast("Não foi possível ler o arquivo."); };
    leitor.readAsText(arquivo);
  }

  function resetarTudo(apos) {
    var resp = window.confirm("Apagar todas as marcações e o progresso? Essa ação não pode ser desfeita.");
    if (!resp) return;

    var nova = novoEstado();
    if (typeof apos === "function") apos(nova); // pode gerar outra cartela

    estado = nova;
    salvarEstado();
    render();
    toast("Tudo apagado. Comece do zero.");
  }

  // ---------- init ----------

  function init() {
    gridEl = el("grid");

    el("btnSortear").addEventListener("click", sortearValor);

    el("btnOverlayClose").addEventListener("click", fecharOverlay);
    overlayEl.addEventListener("click", function (e) {
      if (e.target === overlayEl) fecharOverlay();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") fecharOverlay();
    });

    // depois de "Apagar tudo", a cartela já está nova
    el("btnExport").addEventListener("click", exportarBackup);
    el("btnImport").addEventListener("click", function () { el("fileImport").click(); });
    el("fileImport").addEventListener("change", function (e) {
      if (e.target.files && e.target.files[0]) importarBackup(e.target.files[0]);
      e.target.value = "";
    });
    // "Apagar tudo" gera uma cartela nova (a cartela só muda nesse momento)
    el("btnReset").addEventListener("click", function () { resetarTudo(function (nova) { nova.cartela = gerarCartela(); }); });

    render();
    registrarServiceWorker();
  }

  function registrarServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    if (location.protocol !== "https:" && location.hostname !== "localhost") return;
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () { /* offline é opcional */ });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
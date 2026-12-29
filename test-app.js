// Teste automatizado da Cartela Bingo (Playwright, headless Chromium).
// Executar: node test-app.js  (com servidor em http://127.0.0.1:8765/)
const { chromium } = require("playwright");

const BASE = process.env.BASE || "http://127.0.0.1:8765/";
const results = [];
let failures = 0;

function check(name, cond, extra = "") {
  results.push({ name, ok: !!cond, extra });
  if (!cond) failures++;
  console.log((cond ? "PASS" : "FAIL") + "  " + name + (extra ? "  -> " + extra : ""));
}

function moneyToNumber(text) {
  return Number(String(text).replace(/[^0-9]/g, ""));
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, // tamanho aproximado de iPhone
    serviceWorkers: "block" // sempre usa o JS atual, sem cache antigo
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });

  // ---------- 1. carregamento ----------
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForSelector(".cell");

  const totalCels = await page.locator(".cell").count();
  check("carrega a página sem erros", errors.length === 0, errors.join(" | "));
  check("cartela com 25 células", totalCels === 25, "found=" + totalCels);

  const valores = await page.locator(".cell .value").allTextContents();
  const numeros = valores.map((t) => Number(String(t).replace(/[^0-9]/g, "")));
  check("todos os valores >= R$ 20", numeros.every((n) => n >= 20), "min=" + Math.min(...numeros));
  check("todos os valores <= R$ 800", numeros.every((n) => n <= 800), "max=" + Math.max(...numeros));
  check("todas as células com valor único", new Set(numeros).size === 25, "únicos=" + new Set(numeros).size);
  check("total inicial R$ 0", (await page.locator("#totalValue").textContent()).trim() === "R$ 0");
  check("progresso 0%", (await page.locator("#percentText").textContent()).trim() === "0% da meta");
  check("histórico vazio", (await page.locator("#historyPill").textContent()).trim() === "0 marcações");

  // ---------- 2. marcar célula ----------
  const valorAlvo = numeros[0];
  await page.locator(".cell").first().click();
  await page.waitForTimeout(200);

  check("total atualizado após marcar",
        (await page.locator("#totalValue").textContent()).trim() === "R$ " + valorAlvo,
        "total=" + (await page.locator("#totalValue").textContent()).trim());
  check("célula marcada tem classe .marked", (await page.locator(".cell.marked").count()) === 1);
  check("histórico mostra 1 marcação", (await page.locator("#historyPill").textContent()).trim() === "1 marcação");
  check("histórico mostra valor", (await page.locator(".hist-value").first().textContent()).trim() === "R$ " + valorAlvo);
  check("célula mostra data (dd/mm)",
        /\d{2}\/\d{2}$/.test((await page.locator(".cell.marked .date").textContent()).trim()),
        "data=" + (await page.locator(".cell.marked .date").textContent()).trim());
  check("hoje mostra soma", (await page.locator("#todayInfo").textContent()).includes("R$ " + valorAlvo));

  // ---------- 3. persistência (recarregar) ----------
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(".cell");
  check("marcação persiste após recarregar", (await page.locator(".cell.marked").count()) === 1);
  check("total persiste após recarregar", (await page.locator("#totalValue").textContent()).trim() === "R$ " + valorAlvo);

  // ---------- 4. desmarcar (toque de novo) ----------
  await page.locator(".cell.marked").click();
  await page.waitForTimeout(150);
  check("desmarcar apaga marcação", (await page.locator(".cell.marked").count()) === 0);
  check("total volta a R$ 0", (await page.locator("#totalValue").textContent()).trim() === "R$ 0");
  check("histórico volta a vazio", (await page.locator("#historyPill").textContent()).trim() === "0 marcações");

  // ---------- 5. várias marcações em dias diferentes (incluindo dias passados) ----------
  const cartelaAtual = await page.evaluate(() => JSON.parse(localStorage.getItem("cartelaBingo.v1")).cartela);
  const v = (i) => cartelaAtual[i];

  await page.evaluate((marcacoes) => {
    const key = "cartelaBingo.v1";
    const raw = JSON.parse(localStorage.getItem(key));
    raw.marcacoes = marcacoes;
    localStorage.setItem(key, JSON.stringify(raw));
  }, [
    { id: "a1", valor: v(0), data: "2026-12-01", marcadoEm: new Date().toISOString() },
    { id: "a2", valor: v(1), data: "2026-12-01", marcadoEm: new Date().toISOString() },
    { id: "a3", valor: v(2), data: "2026-12-02", marcadoEm: new Date().toISOString() },
    { id: "a4", valor: v(3), data: "2026-12-03", marcadoEm: new Date().toISOString() },
    { id: "a5", valor: v(4), data: "2026-12-04", marcadoEm: new Date().toISOString() },
    { id: "a6", valor: v(5), data: "2026-12-05", marcadoEm: new Date().toISOString() }
  ]);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(300);

  const somaTudo = v(0) + v(1) + v(2) + v(3) + v(4) + v(5);
  check("total soma marcações de dias passados",
        moneyToNumber(await page.locator("#totalValue").textContent()) === somaTudo,
        "total=" + (await page.locator("#totalValue").textContent()).trim() + " esperado=" + somaTudo);
  check("histórico agrupa por dia (5 dias distintos)", (await page.locator(".day-head").count()) === 5,
        "dias=" + (await page.locator(".day-head").count()));
  check("contador de marcações correto", (await page.locator("#historyPill").textContent()).trim() === "6 marcações");
  check("células marcadas mostram data curta",
        (await page.locator(".cell.marked").count()) === 6 &&
        (await page.locator(".cell.marked .date").first().textContent()).trim().length === 5,
        "marcadas=" + (await page.locator(".cell.marked").count()));
  check("cabeçalho de dia mostra soma do dia",
        (await page.locator(".hist-day-total").first().textContent()).includes("R$ "));

  // remove uma marcação pelo ✕ (esperado calculado a partir do total atual)
  const totalAntes = moneyToNumber(await page.locator("#totalValue").textContent());
  await page.locator(".hist-clear").first().click();
  await page.waitForTimeout(200);
  const totalDepois = moneyToNumber(await page.locator("#totalValue").textContent());
  check("remover marcação pelo ✕ atualiza total", totalDepois < totalAntes,
        "antes=" + totalAntes + " depois=" + totalDepois);

  // ---------- 6. abrir o detalhe de backup ----------
  const detalhe = page.locator("details.card").first();
  check("detalhe de backup começa fechado", (await detalhe.evaluate((d) => d.open)) === false);
  await detalhe.locator("summary").click();
  await page.waitForTimeout(200);
  check("detalhe de backup abre", await page.locator("#btnReset").isVisible());

  // ---------- 7. apagar tudo ----------
  page.on("dialog", (d) => d.accept());
  await page.locator("#btnReset").click();
  await page.waitForTimeout(200);
  check("apagar tudo limpa marcações", (await page.locator(".cell.marked").count()) === 0);
  check("apagar tudo zera total", (await page.locator("#totalValue").textContent()).trim() === "R$ 0");
  check("apagar tudo regenera a cartela (25 valores)", (await page.locator(".cell").count()) === 25);
  check("apagar tudo zera histórico", (await page.locator("#historyPill").textContent()).trim() === "0 marcações");
  check("apagar tudo permite marcar", await page.locator(".cell").first().isEnabled());

  // ---------- 8. cartela inválida no storage é descartada ----------
  await page.evaluate(() => {
    const key = "cartelaBingo.v1";
    localStorage.setItem(key, JSON.stringify({
      version: 1, ano: new Date().getFullYear(),
      cartela: Array(25).fill(99999), marcacoes: []
    }));
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(".cell");
  check("cartela inválida no storage é descartada", (await page.locator(".cell").count()) === 25);

  // ---------- 9. backup: exportar e restaurar ----------
  await detalhe.locator("summary").click(); // garante o painel aberto
  await page.waitForTimeout(200);
  const downloads = [];
  page.on("download", (d) => downloads.push(d));
  await page.locator("#btnExport").click();
  await page.waitForTimeout(500);
  check("exportação gera arquivo de backup", downloads.length === 1, "downloads=" + downloads.length);
  if (downloads.length) {
    const p = await downloads[0].path();
    const fs = require("fs");
    const txt = fs.readFileSync(p, "utf8");
    check("backup é JSON válido com cartela", (() => {
      try {
        const o = JSON.parse(txt);
        const estado = o.estado || o;
        return estado.cartela && estado.cartela.length === 25;
      } catch (e) { return false; }
    })());
    check("backup novo tem metadados", (() => {
      try { const o = JSON.parse(txt); return o.app === "cartela-bingo" && o.exportadoEm; }
      catch (e) { return false; }
    })());
  }

  await page.setInputFiles("#fileImport", {
    name: "invalido.json", mimeType: "application/json", buffer: Buffer.from("nao e json")
  });
  await page.waitForTimeout(300);
  check("arquivo inválido não corrompe o app", (await page.locator(".cell").count()) === 25);

  // ---------- 10. meta batida com 25 marcações em dias passados ----------
  const somaMeta = await page.evaluate(() => {
    const key = "cartelaBingo.v1";
    const raw = JSON.parse(localStorage.getItem(key));
    const dias = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"];
    raw.marcacoes = raw.cartela.map((valor, i) => ({
      id: "meta-" + i,
      valor: valor,
      data: dias[i % dias.length],
      marcadoEm: new Date().toISOString()
    }));
    localStorage.setItem(key, JSON.stringify(raw));
    return raw.marcacoes.reduce((a, m) => a + m.valor, 0);
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(500);

  await page.waitForTimeout(800);
  check("25 marcações persistem após reload",
        (await page.evaluate(() => JSON.parse(localStorage.getItem("cartelaBingo.v1")).marcacoes.length)) === 25);
  check("overlay de meta aparece ao bater R$ 6.000", await page.locator("#overlay").isVisible().catch(() => false));
  const totalMeta = (await page.locator("#totalValue").textContent()).trim();
  check("total bate a meta (>= R$ 6.000)", moneyToNumber(totalMeta) >= 6000,
        "total=" + totalMeta + " somaCartela=" + somaMeta);
  check("barra cheia", (await page.locator("#barFill").evaluate((el) => el.style.width)) === "100%");
  check("histórico lista as 25 marcações", (await page.locator("#historyPill").textContent()).trim() === "25 marcações");
  check("overlay fecha ao clicar",
        await page.locator("#btnOverlayClose").click({ force: true })
          .then(() => page.locator("#overlay").isHidden())
          .catch(() => false));

  check("nenhum erro de página no fim", errors.length === 0, errors.join(" | "));

  await browser.close();

  const pass = results.filter((r) => r.ok).length;
  console.log("\n==== " + pass + "/" + results.length + " testes passaram ==== ");
  if (failures) process.exit(1);
})().catch((e) => { console.error("ERRO FATAL:", e); process.exit(1); });
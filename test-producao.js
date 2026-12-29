// Testa o site publicado (GitHub Pages): carregamento, service worker e offline.
const { chromium } = require("playwright");

const URL_PROD = process.env.PROD || "https://devgui01.github.io/cartela-bingo/";
const results = [];
let failures = 0;

function check(name, cond, extra = "") {
  results.push({ name, ok: !!cond, extra });
  if (!cond) failures++;
  console.log((cond ? "PASS" : "FAIL") + "  " + name + (extra ? "  -> " + extra : ""));
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true
  });
  const page = await context.newPage();
  const erros = [];
  page.on("pageerror", (e) => erros.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") erros.push("console: " + m.text().slice(0, 200)); });

  // ---------- carregamento em produção ----------
  const resp = await page.goto(URL_PROD, { waitUntil: "networkidle", timeout: 45000 });
  check("site responde 200", resp && resp.status() === 200, "status=" + (resp && resp.status()));
  await page.waitForSelector(".cell", { timeout: 30000 });

  check("25 células na cartela", (await page.locator(".cell").count()) === 25);
  check("sem erros de console na carga", erros.length === 0, erros.join(" | "));

  const valores = await page.locator(".cell .value").allTextContents();
  const nums = valores.map((t) => Number(String(t).replace(/[^0-9]/g, "")));
  check("todos os valores entre R$ 20 e R$ 800", nums.every((n) => n >= 20 && n <= 800),
        "min=" + Math.min(...nums) + " max=" + Math.max(...nums));
  check("valores únicos", new Set(nums).size === 25);

  // ---------- service worker ----------
  // no primeiro load o SW ainda não controla a página; espera a ativação
  const sw = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg && !navigator.serviceWorker.controller) {
      await navigator.serviceWorker.ready;
    }
    const reg2 = await navigator.serviceWorker.getRegistration();
    return {
      scope: reg2 && reg2.scope ? reg2.scope : null,
      controle: !!navigator.serviceWorker.controller,
      ativo: !!(reg2 && reg2.active)
    };
  });
  check("service worker registrado", !!sw.scope && sw.scope.indexOf("cartela-bingo") !== -1, JSON.stringify(sw));
  check("página controlada por service worker", sw.controle, JSON.stringify(sw));

  // ---------- instalação (manifest) ----------
  const manifest = await page.evaluate(async () => {
    try {
      const r = await fetch("manifest.json");
      if (!r.ok) return { ok: false, status: r.status };
      const m = await r.json();
      return { ok: true, name: m.name, display: m.display, icons: (m.icons || []).length };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  });
  check("manifest.json válido", manifest.ok && manifest.display === "standalone" && manifest.icons > 0, JSON.stringify(manifest));

  // ---------- offline após cache ----------
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.context().setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
  await page.waitForTimeout(3000);
  const offline = await page.evaluate(() => ({
    cells: document.querySelectorAll(".cell").length,
    total: (document.getElementById("totalValue") || { textContent: "SEM TELA" }).textContent
  }));
  check("funciona offline (cartela carrega)", offline.cells === 25, JSON.stringify(offline));
  await page.context().setOffline(false);

  // ---------- marcar e reiniciar offline ----------
  const valor = nums[0];
  await page.locator(".cell").first().click();
  await page.waitForTimeout(300);
  check("marca célula (offline/online normal)", (await page.locator("#totalValue").textContent()).trim() === "R$ " + valor);

  await browser.close();

  const pass = results.filter((r) => r.ok).length;
  console.log("\n==== " + pass + "/" + results.length + " testes de produção passaram ==== ");
  if (failures) process.exit(1);
})().catch((e) => { console.error("ERRO FATAL:", e); process.exit(1); });
/*
 * cara-propria · medir no navegador
 * Cole no console da página (ou rode pela ferramenta de JavaScript do navegador do agente).
 * Rode em 360, 390 e 1440px, claro e escuro. Devolve um objeto e imprime o resumo.
 * Não muda nada na página.
 */
(() => {
  const vw = window.innerWidth;
  const celular = vw < 768;
  const limite = (arr, n = 12) => arr.slice(0, n);

  const visivel = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none" && +cs.opacity > 0.05;
  };
  const seletor = (el) => {
    if (el.id) return `#${el.id}`;
    const cls = [...el.classList].slice(0, 2).join(".");
    const txt = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30);
    return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}${txt ? ` "${txt}"` : ""}`;
  };

  // cor
  // rgb()/rgba() saem direto do texto. Qualquer outra notação que o Chrome
  // serializa — oklch(), oklab(), color(srgb …), color-mix() — é pintada num
  // canvas 1×1 e lida de volta em sRGB. Sem isso, essas cores não casavam com
  // o regex e o laço pulava o texto em silêncio.
  const lona = document.createElement("canvas");
  lona.width = lona.height = 1;
  const pincel = lona.getContext("2d", { willReadFrequently: true });
  const SENTINELA = "#010203";
  const cacheCor = new Map();
  const cor = (s) => {
    if (!s) return null;
    const m = s.match(/rgba?\(([^)]+)\)/i);
    if (m) {
      const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] };
    }
    if (!pincel) return null;
    if (cacheCor.has(s)) return cacheCor.get(s);
    pincel.fillStyle = SENTINELA;
    const sentinela = pincel.fillStyle;
    pincel.fillStyle = s; // notação não suportada deixa a sentinela no lugar
    let valor = null;
    if (pincel.fillStyle !== sentinela) {
      pincel.clearRect(0, 0, 1, 1);
      pincel.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = pincel.getImageData(0, 0, 1, 1).data;
      pincel.clearRect(0, 0, 1, 1);
      valor = { r, g, b, a: a / 255 };
    }
    cacheCor.set(s, valor);
    return valor;
  };
  const lum = ({ r, g, b }) => {
    const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const mistura = (cima, baixo) => ({
    r: cima.r * cima.a + baixo.r * (1 - cima.a),
    g: cima.g * cima.a + baixo.g * (1 - cima.a),
    b: cima.b * cima.a + baixo.b * (1 - cima.a),
    a: 1,
  });
  const fundoDe = (el) => {
    const camadas = [];
    let imagem = false;
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== "none" && !/repeating-linear-gradient/.test(cs.backgroundImage)) imagem = true;
      const bruto = cs.backgroundColor;
      const c = cor(bruto);
      if (!c) { if (bruto && !/^rgba?\(0, 0, 0, 0\)$/.test(bruto) && bruto !== "transparent") imagem = true; }
      else if (c.a > 0) { camadas.push(c); if (c.a >= 1) break; }
    }
    let base = cor(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
    if (base.a < 1) base = mistura(base, { r: 255, g: 255, b: 255, a: 1 });
    for (let i = camadas.length - 1; i >= 0; i--) base = mistura(camadas[i], base);
    return { cor: base, imagem };
  };
  const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

  // 1. rolagem horizontal
  const larguraDoc = document.documentElement.scrollWidth;
  const vazam = [];
  if (larguraDoc > vw + 1) {
    for (const el of document.body.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.right > vw + 1 && r.width > 0 && visivel(el)) {
        // guarda só o mais externo de cada galho
        if (!vazam.some((v) => v.el.contains(el))) vazam.push({ el, sobra: Math.round(r.right - vw) });
      }
    }
  }

  // 2. texto e contraste
  const textoPequeno = [];
  const contrasteRuim = [];
  const sobreImagem = [];
  const coresNaoLidas = [];
  const familias = new Map();
  const vistosTexto = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.textContent.trim().length > 1 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement;
    if (!el || vistosTexto.has(el) || /^(SCRIPT|STYLE|NOSCRIPT|SVG|TITLE)$/.test(el.tagName) || !visivel(el)) continue;
    vistosTexto.add(el);
    const cs = getComputedStyle(el);
    const tam = parseFloat(cs.fontSize);
    const peso = parseInt(cs.fontWeight, 10) || 400;
    const txt = el.textContent.trim();
    const rotulo = cs.textTransform === "uppercase" || txt.length <= 24;
    familias.set(cs.fontFamily.split(",")[0].replace(/["']/g, "").trim(), (familias.get(cs.fontFamily.split(",")[0].replace(/["']/g, "").trim()) || 0) + 1);

    if (tam < 12 || (tam < 15 && !rotulo && txt.length > 40)) textoPequeno.push({ onde: seletor(el), tamanho: tam });

    const fg = cor(cs.color);
    if (!fg) { if (coresNaoLidas.length < 8) coresNaoLidas.push({ onde: seletor(el), cor: cs.color }); continue; }
    const { cor: bg, imagem } = fundoDe(el);
    const grande = tam >= 24 || (tam >= 18.66 && peso >= 700);
    const minimo = grande ? 3 : 4.5;
    const c = contraste(mistura(fg, bg), bg);
    if (imagem) { if (sobreImagem.length < 8) sobreImagem.push(seletor(el)); }
    else if (c < minimo) contrasteRuim.push({ onde: seletor(el), contraste: +c.toFixed(2), minimo });
  }

  // 3. alvos de toque
  const alvoPequeno = [];
  for (const el of document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=switch], summary, label[for]")) {
    if (!visivel(el)) continue;
    const r = el.getBoundingClientRect();
    const inline = el.tagName === "A" && getComputedStyle(el).display === "inline" && el.closest("p, li");
    if (inline) continue;
    if (r.width < 44 || r.height < 44) alvoPequeno.push({ onde: seletor(el), tamanho: `${Math.round(r.width)}×${Math.round(r.height)}` });
  }

  // 4. imagens
  const imgSemDimensao = [];
  const imgSemAlt = [];
  for (const img of document.images) {
    if (!img.hasAttribute("alt")) imgSemAlt.push(img.currentSrc || img.src);
    const cs = getComputedStyle(img);
    if (!img.getAttribute("width") && !img.getAttribute("height") && cs.aspectRatio === "auto") imgSemDimensao.push(img.currentSrc || img.src);
  }

  // 5. emoji como ícone
  // Exige Emoji_Presentation ou o seletor FE0F: ©, ® e ™ são
  // Extended_Pictographic, mas não são emoji por si — só o glifo.
  const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/u;
  const emojiIcone = [];
  for (const el of document.querySelectorAll("button, a, h1, h2, h3, h4, nav li, [role=menuitem], [role=tab]")) {
    if (EMOJI.test(el.textContent) && visivel(el)) emojiIcone.push(seletor(el));
  }

  // 6. blocos cheios na cor de ação
  const raizCS = getComputedStyle(document.documentElement);
  const tokenAcao = ["--acao", "--accent", "--primary", "--color-primary"].map((t) => raizCS.getPropertyValue(t).trim()).find(Boolean);
  let blocosAcao = null;
  if (tokenAcao) {
    const sonda = document.createElement("i");
    sonda.style.color = tokenAcao;
    document.body.appendChild(sonda);
    const corAcao = getComputedStyle(sonda).color;
    sonda.remove();
    blocosAcao = [];
    for (const el of document.body.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width * r.height > 40000 && getComputedStyle(el).backgroundColor === corAcao && visivel(el)) blocosAcao.push(seletor(el));
    }
  }

  // 7. estrutura
  const h1 = document.querySelectorAll("h1").length;
  const animando = document.getAnimations ? document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getComputedTiming().iterations === Infinity).length : 0;

  const resultado = {
    largura: vw,
    rolagemHorizontal: larguraDoc > vw + 1 ? { sobra: larguraDoc - vw, culpados: limite(vazam).map((v) => `${seletor(v.el)} (+${v.sobra}px)`) } : false,
    textoPequeno: limite(textoPequeno),
    contrasteRuim: limite(contrasteRuim),
    textoSobreImagem_conferirNoOlho: sobreImagem,
    corNaoMedida: limite(coresNaoLidas),
    alvoDeToquePequeno: celular ? limite(alvoPequeno) : `${alvoPequeno.length} (só conta no celular; rode a 360/390px)`,
    imagemSemDimensao: limite(imgSemDimensao),
    imagemSemAlt: limite(imgSemAlt),
    emojiComoIcone: limite(emojiIcone),
    familiasDeFonte: Object.fromEntries([...familias].sort((a, b) => b[1] - a[1])),
    blocosCheiosNaCorDeAcao: blocosAcao === null ? "token --acao/--accent não encontrado" : blocosAcao,
    quantidadeDeH1: h1,
    animacoesInfinitas: animando,
  };

  const falhas = [
    resultado.rolagemHorizontal && "rolagem horizontal",
    textoPequeno.length && `${textoPequeno.length} texto(s) pequeno(s)`,
    contrasteRuim.length && `${contrasteRuim.length} contraste(s) abaixo do mínimo`,
    coresNaoLidas.length && `${coresNaoLidas.length} cor(es) não medida(s) — confira no olho`,
    celular && alvoPequeno.length && `${alvoPequeno.length} alvo(s) de toque < 44px`,
    imgSemDimensao.length && `${imgSemDimensao.length} imagem(ns) sem dimensão`,
    imgSemAlt.length && `${imgSemAlt.length} imagem(ns) sem alt`,
    emojiIcone.length && `${emojiIcone.length} emoji(s) como ícone`,
    familias.size > 3 && `${familias.size} famílias de fonte`,
    Array.isArray(blocosAcao) && blocosAcao.length > 1 && `${blocosAcao.length} blocos cheios na cor de ação (o certo é 1)`,
    h1 !== 1 && `${h1} h1 (o certo é 1)`,
    animando && `${animando} animação(ões) infinita(s)`,
  ].filter(Boolean);

  console.log(`%ccara-propria · ${vw}px · ${falhas.length ? falhas.length + " falha(s)" : "sem falha medida"}`, "font-weight:700");
  falhas.forEach((f) => console.log("  ✗ " + f));
  console.log(resultado);
  return resultado;
})();

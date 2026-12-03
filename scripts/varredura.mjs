#!/usr/bin/env node
// cara-propria · varredura estática
// Uso: node varredura.mjs <pasta-do-projeto> [--json]
// Sem dependências. Lê CSS, HTML e componentes e aponta o que denuncia cara de IA.
// Sai com código 1 se encontrar ERRO.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, extname } from "node:path";

const USO = `cara-propria · varredura estática

Uso:
  node scripts/varredura.mjs <pasta-do-projeto> [--json]

  --json   saída em JSON (para outro agente ler)
  --help   esta ajuda

Códigos de saída:
  0  nenhum ERRO
  1  encontrou ERRO
  2  caminho inválido, opção desconhecida ou nenhum arquivo lido`;

const args = process.argv.slice(2);
const comoJson = args.includes("--json");
const querAjuda = args.includes("--help") || args.includes("-h");
const desconhecido = args.find((a) => a.startsWith("-") && !["--json", "--help", "-h"].includes(a));
const raiz = args.find((a) => !a.startsWith("-")) || ".";

if (querAjuda) {
  console.log(USO);
  process.exit(0);
}
if (desconhecido) {
  console.error(`cara-propria · opção desconhecida: ${desconhecido}\n\n${USO}`);
  process.exit(2);
}
try {
  statSync(raiz);
} catch {
  console.error(`cara-propria · caminho não encontrado: ${raiz}\nNada foi lido. Confira o caminho — varredura que não lê nada não é varredura limpa.`);
  process.exit(2);
}

const PULAR = new Set(["node_modules", ".git", ".next", "dist", "build", "out", ".output", ".svelte-kit", ".vercel", ".netlify", "coverage", ".turbo", ".cache", "vendor", "server-dist"]);
const EXTS = new Set([".css", ".scss", ".sass", ".less", ".html", ".htm", ".jsx", ".tsx", ".js", ".ts", ".vue", ".svelte", ".astro", ".mdx"]);
const MAX_BYTES = 600_000;

function* arquivos(dir) {
  try { if (statSync(dir).isFile()) { yield dir; return; } } catch { return; }
  let itens;
  try { itens = readdirSync(dir); } catch { return; }
  for (const nome of itens) {
    if (PULAR.has(nome) || nome.startsWith(".")) continue;
    const caminho = join(dir, nome);
    let st;
    try { st = statSync(caminho); } catch { continue; }
    if (st.isDirectory()) yield* arquivos(caminho);
    else if (EXTS.has(extname(nome).toLowerCase()) && st.size <= MAX_BYTES && !/\.min\.|\.d\.ts$|\.test\.|\.spec\./.test(nome)) yield caminho;
  }
}

const achados = [];
const marcar = (nivel, regra, arq, linha, trecho, conserto) =>
  achados.push({ nivel, regra, arquivo: relative(raiz, arq) || arq, linha, trecho: (trecho || "").trim().slice(0, 140), conserto });

const linhaDe = (texto, indice) => texto.slice(0, indice).split("\n").length;

function cada(texto, re, fn) {
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(texto))) { fn(m); if (!re.global) break; }
}

const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/u; // seta, ▲, ✓ não contam
const EMOJI_G = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/gu;
const ROXO = /(#(?:8b5cf6|7c3aed|6d28d9|a855f7|9333ea|a78bfa|c084fc|6366f1|4f46e5|818cf8|d946ef|ec4899)\b|\bviolet\b|\bpurple\b|\bindigo\b|rgb\(\s*(?:139,\s*92,\s*246|124,\s*58,\s*237|168,\s*85,\s*247|99,\s*102,\s*241))/i;
const CLICHES = [
  /\beleve (seu|sua|o seu|a sua)\b/i, /\brevolucion[aá]ri/i, /\bsolu[cç][aã]o completa\b/i, /\bbem-vindo ao nosso\b/i,
  /\bsaiba mais\b/i, /\bclique aqui\b/i, /\bdesbloqueie\b/i, /\bpotencialize\b/i, /\balavanc(ar|ue)\b/i,
  /\bnenhum dado encontrado\b/i, /\blorem ipsum\b/i, /\bqualidade e excel[eê]ncia\b/i, /\bnext[- ]level\b/i,
  /\bunlock (your|the)\b/i, /\belevate your\b/i, /\bseamless(ly)?\b/i, /\brevolutioniz/i, /\bsupercharge\b/i,
  /\bempower(s|ing)? (you|your)\b/i, /\bwelcome to our\b/i, /\bcutting[- ]edge\b/i, /\bgame[- ]chang/i,
];
// escalas 1,25 a partir de 15, 16 e 17px (painel denso, padrão, público amplo)
const ESCALA_TIPO = new Set([11, 12, 13, 14, 15, 16, 17, 19, 20, 21, 23, 25, 27, 29, 31, 33, 37, 39, 42, 46, 49, 52, 57, 61, 65, 72, 76, 81]);

const familias = new Map(); // família -> arquivo
let temReducedMotion = false;
let arquivosComKeyframes = [];
let totalBackdrop = 0, totalDark = 0, totalCinzaPadrao = 0;
let vistos = 0;

for (const arq of arquivos(raiz)) {
  let texto;
  try { texto = readFileSync(arq, "utf8"); } catch { continue; }
  vistos++;
  const ext = extname(arq).toLowerCase();
  const ehEstilo = [".css", ".scss", ".sass", ".less"].includes(ext);
  const ehMarcacao = !ehEstilo;
  const ehArquivoDeTokens = /:root\s*[{,]|@theme\b|tailwind\.config|theme\.(t|j)s$|tokens?\.(css|ts|js)$/i.test(texto.slice(0, 4000)) || /tailwind\.config|tokens?\./i.test(arq);

  if (/prefers-reduced-motion|useReducedMotion|motion-reduce:|motion-safe:/.test(texto)) temReducedMotion = true;
  if (/@keyframes|animation\s*:|animate-\[|framer-motion|from ["']motion/.test(texto)) arquivosComKeyframes.push(arq);

  // 1. Gradiente roxo-azul / neon
  cada(texto, /(linear|radial|conic)-gradient\(([^;{}]*)\)/gi, (m) => {
    if (ROXO.test(m[2])) marcar("ERRO", "gradiente roxo/índigo", arq, linhaDe(texto, m.index), m[0], "troque pelos neutros do mundo + a cor de ação; gradiente só se o mundo pede");
  });
  cada(texto, /\b(?:bg-gradient-to-\w+|bg-linear-\w+)[^"'`]*\bfrom-(?:purple|violet|indigo|fuchsia|pink)-\d+/g, (m) =>
    marcar("ERRO", "gradiente roxo/índigo (Tailwind)", arq, linhaDe(texto, m.index), m[0], "troque pelos neutros do mundo + a cor de ação"));
  cada(texto, /\b(?:shadow|drop-shadow)-\[?[^\s"'`]*(?:purple|violet|indigo|fuchsia)/g, (m) =>
    marcar("ERRO", "glow neon", arq, linhaDe(texto, m.index), m[0], "sombra na cor da tinta, alfa baixo"));

  // 2. Vidro
  cada(texto, /backdrop-filter\s*:\s*blur|\bbackdrop-blur(-\w+)?\b/g, (m) => { totalBackdrop++; if (totalBackdrop <= 3) marcar("AVISO", "vidro (backdrop blur)", arq, linhaDe(texto, m.index), m[0], "material do mundo; vidro só se o mundo pede, e uma vez"); });

  // 3. transition: all
  cada(texto, /transition\s*:\s*all\b|\btransition-all\b/g, (m) =>
    marcar("AVISO", "transition: all", arq, linhaDe(texto, m.index), m[0], "liste as propriedades (background-color, border-color, color, transform) 120–260ms"));

  // 4. Hex solto fora do arquivo de tokens
  if (!ehArquivoDeTokens) {
    let n = 0, primeiro = null;
    cada(texto, /(?<![\w&-])#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})\b(?!\s*[:{])/gi, (m) => {
      const antes = texto.slice(Math.max(0, m.index - 40), m.index);
      if (/url\(|href=|xmlns|data:image|%23|stop-color|fill=|stroke=/.test(antes)) return;
      n++; if (!primeiro) primeiro = m;
    });
    if (n >= 3) marcar(ehEstilo ? "AVISO" : "ERRO", `hex solto (${n}×)`, arq, linhaDe(texto, primeiro.index), primeiro[0], "use var(--token) ou a classe do tema");
  }

  // 5. Famílias de fonte
  cada(texto, /font-family\s*:\s*([^;}{]+)/gi, (m) => {
    const f = m[1].split(",")[0].replace(/["']/g, "").trim();
    if (f && !/^var\(|inherit|initial|ui-|system-ui|-apple-system|sans-serif|serif|monospace/i.test(f)) familias.set(f.toLowerCase(), arq);
  });
  cada(texto, /--font-[\w-]+\s*:\s*["']?([A-Z][^"',;]+)/g, (m) => familias.set(m[1].trim().toLowerCase(), arq));

  // 6. Tamanhos fora da escala / espaço fora da base
  const foraDaEscala = new Map(); // tamanho -> primeira ocorrência
  cada(texto, /\btext-\[(\d+(?:\.\d+)?)px\]|font-size\s*:\s*(\d+(?:\.\d+)?)px/g, (m) => {
    const v = +(m[1] || m[2]);
    if (v < 11) marcar("ERRO", "fonte abaixo de 11px", arq, linhaDe(texto, m.index), m[0], "rótulo ≥ 12px, leitura ≥ 15px");
    else if (!ESCALA_TIPO.has(Math.round(v)) && v < 120 && !foraDaEscala.has(v)) foraDaEscala.set(v, m);
  });
  if (foraDaEscala.size >= 3) {
    const primeiro = [...foraDaEscala.values()][0];
    marcar("AVISO", `tamanhos de fonte fora da escala (${[...foraDaEscala.keys()].sort((a, b) => a - b).join(", ")}px)`, arq, linhaDe(texto, primeiro.index), "", "use os degraus da escala 1,25 (ou escreva o porquê)");
  }
  cada(texto, /\b(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-x|space-y)-\[(\d+)px\]/g, (m) => {
    if (+m[1] % 4 !== 0) marcar("AVISO", "espaço fora da base de 8", arq, linhaDe(texto, m.index), m[0], "múltiplo de 8 (4 só dentro de componente pequeno)");
  });

  // 7. z-index exagerado, !important
  cada(texto, /z-index\s*:\s*(\d{3,})|\bz-\[(\d{3,})\]/g, (m) => {
    if (+(m[1] || m[2]) >= 999) marcar("AVISO", "z-index exagerado", arq, linhaDe(texto, m.index), m[0], "escala de camadas 10/20/30/40/50");
  });
  let imp = (texto.match(/!important/g) || []).length;
  if (imp > 5 && !/prefers-reduced-motion/.test(texto)) marcar("AVISO", `!important (${imp}×)`, arq, 1, "", "resolva por especificidade ou @layer");

  // 8. Cinza padrão e dark: espalhado
  totalCinzaPadrao += (texto.match(/\b(?:bg|text|border)-(?:gray|slate|zinc|neutral)-\d{2,3}\b/g) || []).length;
  totalDark += (texto.match(/\bdark:[\w-]+/g) || []).length;

  if (ehMarcacao) {
    // 9. Emoji como ícone
    cada(texto, /<(button|a|h[1-6]|li|label|summary)\b[^>]*>([^<]{0,80})/gi, (m) => {
      if (EMOJI.test(m[2])) marcar("ERRO", "emoji como ícone", arq, linhaDe(texto, m.index), m[0], "ícone de uma biblioteca só (Lucide), traço uniforme, ou nada");
    });
    const linhasEmoji = [];
    texto.split("\n").forEach((l, i) => { if (!/^\s*(\/\/|\*|\/\*|<!--)/.test(l) && EMOJI_G.test(l)) linhasEmoji.push(i + 1); EMOJI_G.lastIndex = 0; });
    if (linhasEmoji.length >= 3) marcar("AVISO", `emoji no texto (${linhasEmoji.length} linhas)`, arq, linhasEmoji[0], "", "confira se algum está fazendo papel de ícone");

    // 10. Imagem sem dimensão / sem alt
    cada(texto, /<img\b[^>]*>/gi, (m) => {
      const tag = m[0];
      if (!/\balt\s*=/.test(tag)) marcar("ERRO", "imagem sem alt", arq, linhaDe(texto, m.index), tag, "alt descritivo (ou alt=\"\" se decorativa)");
      if (!/\bwidth\s*=|\bfill\b|aspect-|style=\{?["'{][^>]*aspect-ratio/.test(tag)) marcar("AVISO", "imagem sem width/height", arq, linhaDe(texto, m.index), tag, "width e height (ou aspect-ratio) para não pular layout");
    });

    // 11. Div clicável
    cada(texto, /<div\b[^>]*\bonClick\s*=/g, (m) => {
      if (!/role\s*=\s*["']button/.test(m[0])) marcar("AVISO", "div clicável", arq, linhaDe(texto, m.index), m[0], "use <button> (foco e teclado de graça)");
    });

    // 12. Clichês de copy
    for (const re of CLICHES) {
      const m = re.exec(texto);
      if (m) marcar("AVISO", "frase de IA", arq, linhaDe(texto, m.index), texto.slice(Math.max(0, m.index - 20), m.index + 60).replace(/\s+/g, " "), "o resultado concreto, com número; o que acontece ao clicar");
    }

    // 13. Três cards iguais (heurística Tailwind)
    cada(texto, /\bgrid-cols-3\b|\bmd:grid-cols-3\b|\blg:grid-cols-3\b/g, (m) => {
      const viz = texto.slice(m.index, m.index + 1500);
      if ((viz.match(/rounded-(?:xl|2xl|3xl|lg)/g) || []).length >= 3) marcar("AVISO", "grade de 3 cards iguais", arq, linhaDe(texto, m.index), m[0], "nomeie a estrutura dominante (05-composicao.md); 4/4/4 não é padrão");
    });
  }
}

// Conclusões do projeto todo
if (familias.size > 3) marcar("AVISO", `famílias de fonte demais (${familias.size}): ${[...familias.keys()].join(", ")}`, raiz, 0, "", "2 famílias + 1 mono; acima disso, escreva o papel de cada uma no DESIGN.md");
if (arquivosComKeyframes.length && !temReducedMotion) marcar("ERRO", "animação sem prefers-reduced-motion", arquivosComKeyframes[0], 0, `${arquivosComKeyframes.length} arquivo(s) animam`, "envolva em @media (prefers-reduced-motion: no-preference) ou desligue em reduce");
if (totalBackdrop > 3) marcar("AVISO", `vidro em ${totalBackdrop} lugares`, raiz, 0, "", "vidro só se o mundo pede, e uma vez");
if (totalCinzaPadrao > 40) marcar("AVISO", `cinzas padrão do Tailwind (${totalCinzaPadrao}×)`, raiz, 0, "", "neutros próprios puxados para o material, expostos como tokens");
if (totalDark > 40) marcar("AVISO", `dark: espalhado (${totalDark}×)`, raiz, 0, "", "redefina os tokens no tema escuro em vez de dark: por componente");

const erros = achados.filter((a) => a.nivel === "ERRO");
const avisos = achados.filter((a) => a.nivel === "AVISO");

if (!vistos) {
  const msg = `nenhum arquivo para varrer em ${raiz} (o script lê ${[...EXTS].join(" ")})`;
  if (comoJson) console.log(JSON.stringify({ arquivos: 0, erros: 0, avisos: 0, achados: [], erro: msg }, null, 2));
  else console.error(`cara-propria · ${msg}\nNada foi medido — isso não é varredura limpa.`);
  process.exit(2);
}

if (comoJson) {
  console.log(JSON.stringify({ arquivos: vistos, erros: erros.length, avisos: avisos.length, achados }, null, 2));
} else {
  console.log(`\ncara-propria · varredura de ${vistos} arquivo(s) em ${raiz}\n`);
  for (const grupo of [["ERRO", erros], ["AVISO", avisos]]) {
    if (!grupo[1].length) continue;
    console.log(`── ${grupo[0]} (${grupo[1].length})`);
    for (const a of grupo[1]) {
      console.log(`  ${a.regra}\n    ${a.arquivo}${a.linha ? ":" + a.linha : ""}${a.trecho ? "  ·  " + a.trecho : ""}\n    → ${a.conserto}`);
    }
    console.log("");
  }
  if (!achados.length) console.log("Nada apontado. Agora abra no navegador (09-verificacao.md): varredura limpa não é tela certa.\n");
  else console.log(`${erros.length} erro(s), ${avisos.length} aviso(s). ERRO se corrige; AVISO se corrige ou ganha porquê escrito.\n`);
}
process.exit(erros.length ? 1 : 0);

// Testes da varredura estática. Sem dependências: node --test (na raiz do repo)
// O que importa aqui é o código de saída: 0 limpo, 1 ERRO, 2 não deu para varrer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "varredura.mjs");

function projeto(arquivos = {}) {
  const dir = mkdtempSync(join(tmpdir(), "cara-propria-"));
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const caminho = join(dir, nome);
    mkdirSync(dirname(caminho), { recursive: true });
    writeFileSync(caminho, conteudo);
  }
  return dir;
}

function rodar(dir, ...args) {
  return spawnSync(process.execPath, [SCRIPT, dir, ...args], { encoding: "utf8", timeout: 30_000 });
}

const LIMPO = "body { color: #1c1b19; background: #f3f1ec; font-size: 16px; }\n";
const COM_ERRO = ".hero { background: linear-gradient(135deg, #7c3aed, #2563eb); }\n";

test("projeto limpo: código 0 e nenhum achado", (t) => {
  const dir = projeto({ "estilo.css": LIMPO });
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const r = rodar(dir);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Nada apontado/);
});

test("ERRO encontrado: código 1", (t) => {
  const dir = projeto({ "estilo.css": COM_ERRO });
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const r = rodar(dir);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /gradiente roxo/);
});

test("pasta inexistente: código 2 em vez de passar em silêncio", (t) => {
  const dir = projeto({});
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const r = rodar(join(dir, "nao-existe"));
  assert.equal(r.status, 2);
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /caminho não encontrado/);
});

test("pasta sem arquivos reconhecidos: código 2", (t) => {
  const dir = projeto({ "leiame.txt": "nada aqui" });
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const r = rodar(dir);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /nenhum arquivo para varrer/);
});

test("--json antes do caminho ainda usa o caminho (não o próprio --json)", (t) => {
  const dir = projeto({ "estilo.css": COM_ERRO });
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const r = rodar(dir, "--json");
  assert.equal(r.status, 1);
  const saida = JSON.parse(r.stdout);
  assert.equal(saida.arquivos, 1);
  assert.ok(saida.erros >= 1);
});

test("--json depois do caminho: mesma saída em JSON", (t) => {
  const dir = projeto({ "estilo.css": LIMPO });
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const r = rodar(dir, "--json");
  assert.equal(r.status, 0);
  const saida = JSON.parse(r.stdout);
  assert.equal(saida.arquivos, 1);
  assert.equal(saida.erros, 0);
});

test("opção desconhecida: código 2 (pega erro de digitação como --jsom)", (t) => {
  const dir = projeto({ "estilo.css": LIMPO });
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const r = rodar(dir, "--jsom");
  assert.equal(r.status, 2);
  assert.match(r.stderr, /opção desconhecida/);
});

test("--help: código 0 e o uso na tela", () => {
  const r = rodar(".", "--help");
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Códigos de saída/);
});

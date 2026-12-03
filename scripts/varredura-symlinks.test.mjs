#!/usr/bin/env node
/**
 * teste-varredura.mjs: garante que a varredura não sai da pasta do projeto.
 *
 *   node scripts/teste-varredura.mjs
 *
 * Sem dependências. Cobre:
 *   - symlink para fora do projeto (ex.: ~/.ssh, .env de outra pasta) não é lido;
 *   - laço de symlink (link -> diretório acima) não duplica nem estoura;
 *   - o alvo passado na linha de comando pode ser um link (segue uma vez);
 *   - CSS com problema dentro do projeto continua sendo acusado.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = join(RAIZ, "scripts", "varredura.mjs");
const CSS_RUIDO = "body{color:#8b5cf6;background:#7c3aed} .x{color:#a855f7}\n";

const rodar = (alvo) =>
  spawnSync(process.execPath, [SCRIPT, alvo, "--json"], { encoding: "utf8" });

const ler = (saida) => JSON.parse(saida);

function projeto() {
  const base = mkdtempSync(join(tmpdir(), "varredura-"));
  const proj = join(base, "projeto");
  mkdirSync(proj, { recursive: true });
  writeFileSync(join(proj, "index.html"), "<h1>ok</h1>\n");
  return { base, proj };
}

test("symlink para fora do projeto não é lido", (t) => {
  const { base, proj } = projeto();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const fora = join(base, "fora-do-projeto");
  mkdirSync(fora);
  writeFileSync(join(fora, "segredo.css"), CSS_RUIDO);
  symlinkSync(fora, join(proj, "assets"));

  const r = rodar(proj);
  assert.equal(r.status, 0, r.stderr);
  const saida = ler(r.stdout);
  assert.equal(saida.arquivos, 1, "só o index.html do projeto");
  assert.equal(saida.achados.length, 0, "nada de fora do projeto no relatório");
  assert.doesNotMatch(r.stdout, /fora-do-projeto|segredo\.css/);
});

test("laço de symlink não duplica arquivos nem estoura", (t) => {
  const { base, proj } = projeto();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  symlinkSync("..", join(proj, "loop"));

  const r = rodar(proj);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(ler(r.stdout).arquivos, 1);
});

test("alvo passado como link ainda é varrido (segue uma vez)", (t) => {
  const { base, proj } = projeto();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const atalho = join(base, "atalho");
  symlinkSync(proj, atalho);

  const r = rodar(atalho);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(ler(r.stdout).arquivos, 1);
});

test("CSS com problema dentro do projeto continua acusado", (t) => {
  const { base, proj } = projeto();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  writeFileSync(join(proj, "tema.css"), CSS_RUIDO);

  const r = rodar(proj);
  const saida = ler(r.stdout);
  assert.equal(saida.arquivos, 2);
  assert.equal(saida.achados.length, 1);
  assert.equal(saida.achados[0].arquivo, "tema.css");
});

test("arquivo direto na linha de comando continua aceito", (t) => {
  const { base, proj } = projeto();
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const arquivo = join(proj, "index.html");

  const r = rodar(arquivo);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(ler(r.stdout).arquivos, 1);
});

'use strict';
// Der git-Weg für Logbuch-Einträge, geprüft gegen ein lokales Repo statt gegen GitHub.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const G = require('../../tools/agent-git.js');

// Eigene, leere git-Konfiguration: Der Test hängt nicht an der Maschine, auf der er läuft.
const LEER = { GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1' };
const WER = { GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@jettenburg.invalid', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@jettenburg.invalid' };
function git(cwd, args, env = {}) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, ...LEER, ...env } });
  assert.equal(r.status, 0, 'git ' + args.join(' ') + ': ' + r.stderr);
  return r.stdout.trim();
}

function baueRepo() {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'jettenburg-test-'));
  const quelle = path.join(ordner, 'quelle.git'), arbeit = path.join(ordner, 'arbeit');
  git(ordner, ['init', '--quiet', '--bare', '-b', 'main', quelle]);
  git(ordner, ['init', '--quiet', '-b', 'main', arbeit]);
  fs.writeFileSync(path.join(arbeit, 'KOMMUNIKATION.md'), '# Logbuch\n\n## Einträge\n\nalt\n');
  fs.writeFileSync(path.join(arbeit, 'spiel.js'), 'let a = 1;\n');
  git(arbeit, ['add', '.']);
  git(arbeit, ['commit', '--quiet', '-m', 'Anfang'], WER);
  git(arbeit, ['remote', 'add', 'origin', quelle]);
  git(arbeit, ['push', '--quiet', 'origin', 'main']);
  return { ordner, quelle, arbeit };
}

test('git-Weg: Eintrag landet als Commit auf neuem Zweig, Arbeitsbaum und Index bleiben unberührt', () => {
  const { ordner, quelle, arbeit } = baueRepo();
  const vorher = process.env;
  process.env = { ...vorher, ...LEER };
  try {
    // Angefangene Arbeit im Arbeitsbaum und im Index darf weder verloren gehen noch im Eintrag landen.
    git(arbeit, ['checkout', '--quiet', '-b', 'claude/paket']);
    fs.writeFileSync(path.join(arbeit, 'spiel.js'), 'let a = 2;\n');
    fs.writeFileSync(path.join(arbeit, 'neu.js'), 'let b = 3;\n');
    git(arbeit, ['add', 'neu.js']);
    const kopfVorher = git(arbeit, ['rev-parse', 'HEAD']), statusVorher = git(arbeit, ['status', '--porcelain']);

    const commit = G.eintragAlsZweig({
      wurzel: arbeit, hauptzweig: 'main', zweig: 'claude/log-1', pfad: 'KOMMUNIKATION.md',
      aendere: alt => alt.replace('## Einträge\n', '## Einträge\n\nneu\n'), betreff: 'Logbuch: Probe', name: 'Claude'
    });

    assert.equal(git(quelle, ['rev-parse', 'refs/heads/claude/log-1']), commit);
    assert.equal(git(quelle, ['rev-parse', commit + '^']), git(quelle, ['rev-parse', 'refs/heads/main']), 'der Eintrag baut auf main auf');
    assert.equal(git(quelle, ['show', commit + ':KOMMUNIKATION.md']), '# Logbuch\n\n## Einträge\n\nneu\n\nalt');
    assert.equal(git(quelle, ['show', commit + ':spiel.js']), 'let a = 1;', 'fremde Dateien bleiben wie auf main');
    assert.equal(git(quelle, ['diff', '--name-only', commit + '^', commit]), 'KOMMUNIKATION.md', 'der Commit ändert nur das Logbuch');
    assert.equal(git(quelle, ['log', '-1', '--format=%s|%an', commit]), 'Logbuch: Probe|Claude', 'ohne eingerichtete Identität zeichnet die KI');
    assert.equal(git(arbeit, ['rev-parse', 'HEAD']), kopfVorher);
    assert.equal(git(arbeit, ['status', '--porcelain']), statusVorher);
    assert.equal(fs.readFileSync(path.join(arbeit, 'spiel.js'), 'utf8'), 'let a = 2;\n');
  } finally { process.env = vorher; fs.rmSync(ordner, { recursive: true, force: true }); }
});

test('git-Weg: Der Eintrag baut auf dem neuesten main der Quelle auf, nicht auf dem lokalen Stand', () => {
  const { ordner, quelle, arbeit } = baueRepo();
  const vorher = process.env;
  process.env = { ...vorher, ...LEER };
  try {
    // Jemand anderes schreibt inzwischen auf main.
    const zweite = path.join(ordner, 'zweite');
    git(ordner, ['clone', '--quiet', quelle, zweite]);
    fs.writeFileSync(path.join(zweite, 'KOMMUNIKATION.md'), '# Logbuch\n\n## Einträge\n\nfremd\n\nalt\n');
    git(zweite, ['commit', '--quiet', '-am', 'Fremder Eintrag'], WER);
    git(zweite, ['push', '--quiet', 'origin', 'main']);

    const commit = G.eintragAlsZweig({
      wurzel: arbeit, hauptzweig: 'main', zweig: 'claude/log-2', pfad: 'KOMMUNIKATION.md',
      aendere: alt => alt.replace('## Einträge\n', '## Einträge\n\nneu\n'), betreff: 'Logbuch: zweite Probe', name: 'Claude'
    });
    assert.equal(git(quelle, ['show', commit + ':KOMMUNIKATION.md']), '# Logbuch\n\n## Einträge\n\nneu\n\nfremd\n\nalt');
  } finally { process.env = vorher; fs.rmSync(ordner, { recursive: true, force: true }); }
});

test('git-Weg: Fehlt die Datei oder scheitert der Push, gibt es einen Fehler mit Grund', () => {
  const { ordner, arbeit } = baueRepo();
  const vorher = process.env;
  process.env = { ...vorher, ...LEER };
  try {
    const auftrag = { wurzel: arbeit, hauptzweig: 'main', zweig: 'claude/log-3', aendere: alt => alt + 'x', betreff: 'Logbuch', name: 'Claude' };
    assert.throws(() => G.eintragAlsZweig({ ...auftrag, pfad: 'gibt-es-nicht.md' }), /git show/);
    assert.throws(() => G.eintragAlsZweig({ ...auftrag, pfad: 'KOMMUNIKATION.md', quelle: 'unbekannt' }), /git fetch/);
  } finally { process.env = vorher; fs.rmSync(ordner, { recursive: true, force: true }); }
});

test('git-Weg: Zweig löschen meldet Erfolg oder Misserfolg, ohne zu werfen', () => {
  const { ordner, quelle, arbeit } = baueRepo();
  const vorher = process.env;
  process.env = { ...vorher, ...LEER };
  try {
    G.eintragAlsZweig({ wurzel: arbeit, hauptzweig: 'main', zweig: 'claude/log-4', pfad: 'KOMMUNIKATION.md', aendere: alt => alt + 'x\n', betreff: 'Logbuch', name: 'Claude' });
    assert.equal(G.loescheZweig({ wurzel: arbeit, zweig: 'claude/log-4' }), true);
    assert.equal(git(quelle, ['branch', '--list', 'claude/log-4']), '');
    assert.equal(G.loescheZweig({ wurzel: arbeit, zweig: 'claude/log-4' }), false);
  } finally { process.env = vorher; fs.rmSync(ordner, { recursive: true, force: true }); }
});

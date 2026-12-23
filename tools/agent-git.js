'use strict';
// git-Weg für Einträge in Logbuch und Entscheidungen. Er wird gebraucht, wo der GitHub-Zugang keine Dateien und Zweige
// über die REST-API schreiben lässt (Cloud-Sitzungen von Claude). Der Eintrag entsteht als Commit direkt auf dem neuesten
// Hauptzweig der Quelle und wird auf einen neuen Zweig geschoben. Arbeitsbaum, Index und HEAD bleiben unberührt,
// angefangene Arbeit am Paket also auch.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function git(wurzel, args, { eingabe, env, frist } = {}) {
  const r = spawnSync('git', args, { cwd: wurzel, encoding: 'utf8', input: eingabe, timeout: frist, env: { ...process.env, ...env }, maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error('git ' + args[0] + ': ' + (r.stderr || r.stdout || r.error?.message || 'fehlgeschlagen').trim().slice(0, 400));
  return r.stdout;
}

// Ist in der Umgebung keine git-Identität eingerichtet, zeichnet die KI mit ihrem Namen.
function identitaet(wurzel, name) {
  const hat = schluessel => spawnSync('git', ['config', schluessel], { cwd: wurzel, encoding: 'utf8', env: process.env }).stdout.trim() !== '';
  if (process.env.GIT_AUTHOR_NAME || (hat('user.name') && hat('user.email'))) return {};
  const post = 'agent@jettenburg.invalid';
  return { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: post, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: post };
}

function eintragAlsZweig({ wurzel, quelle = 'origin', hauptzweig, zweig, pfad, aendere, betreff, name }) {
  git(wurzel, ['fetch', '--quiet', quelle, hauptzweig]);
  const basis = git(wurzel, ['rev-parse', 'FETCH_HEAD']).trim();
  const alt = git(wurzel, ['show', basis + ':' + pfad]);
  const modus = git(wurzel, ['ls-tree', basis, '--', pfad]).split(/\s/)[0] || '100644';
  const blob = git(wurzel, ['hash-object', '-w', '--stdin'], { eingabe: aendere(alt) }).trim();
  const ablage = fs.mkdtempSync(path.join(os.tmpdir(), 'jettenburg-eintrag-'));
  try {
    const env = { GIT_INDEX_FILE: path.join(ablage, 'index') };
    git(wurzel, ['read-tree', basis], { env });
    git(wurzel, ['update-index', '--cacheinfo', modus + ',' + blob + ',' + pfad], { env });
    const baum = git(wurzel, ['write-tree'], { env }).trim();
    const commit = git(wurzel, ['commit-tree', baum, '-p', basis, '-m', betreff], { env: identitaet(wurzel, name) }).trim();
    git(wurzel, ['push', '--quiet', quelle, commit + ':refs/heads/' + zweig]);
    return commit;
  } finally { fs.rmSync(ablage, { recursive: true, force: true }); }
}

function loescheZweig({ wurzel, quelle = 'origin', zweig }) {
  try { git(wurzel, ['push', '--quiet', quelle, '--delete', zweig]); return true; } catch { return false; }
}

// Ist kopf nur der Stand von, in den danach main ohne Konflikt eingemischt wurde? Jeder Commit dazwischen muss ein Merge aus genau dem
// vorigen Stand und einem Commit von main sein, und sein Inhalt muss dem automatischen Ergebnis von git gleichen. Jede Handarbeit im Merge
// fällt so auf. Im Zweifel (alter git, fehlende Historie, kein Netz) false: Dann wird neu geprüft.
function nurEingemischt({ wurzel, quelle = 'origin', hauptzweig, von, kopf }) {
  try {
    // Cloud-Sitzungen klonen flach. Ohne gemeinsamen Vorfahren ließe sich das Einmischen nicht nachrechnen.
    const tiefe = git(wurzel, ['rev-parse', '--is-shallow-repository']).trim() === 'true' ? ['--deepen=500'] : [];
    // Die Kennung von main kommt aus der Antwort der Quelle, nicht aus FETCH_HEAD: Den teilen sich alle Sitzungen und Subagenten im Klon.
    const main = git(wurzel, ['ls-remote', quelle, 'refs/heads/' + hauptzweig], { frist: 30000 }).split('\t')[0];
    if (!/^[0-9a-f]{40}$/.test(main)) return false;
    git(wurzel, ['fetch', '--quiet', ...tiefe, quelle, kopf, main], { frist: 60000 });
    for (let stand = kopf, schritt = 0; schritt < 30; schritt++) {
      if (stand.startsWith(von)) return true;
      const [, ...eltern] = git(wurzel, ['rev-list', '--parents', '-n', '1', stand]).trim().split(' ');
      if (eltern.length !== 2) return false;
      git(wurzel, ['merge-base', '--is-ancestor', eltern[1], main]);
      if (git(wurzel, ['merge-tree', '--write-tree', ...eltern]).trim() !== git(wurzel, ['rev-parse', stand + '^{tree}']).trim()) return false;
      stand = eltern[0];
    }
  } catch { /* nicht nachweisbar */ }
  return false;
}

module.exports = { eintragAlsZweig, loescheZweig, nurEingemischt };

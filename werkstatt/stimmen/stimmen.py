"""Von der Rohaufnahme zur Stimmdatei: schneiden, angleichen, messen, gegenhören. Anleitung: README.md im selben Ordner."""
import argparse
import difflib
import hashlib
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HIER = Path(__file__).resolve().parent
TON = HIER.parents[1] / 'assets/audio'
PROTOKOLL = HIER / 'aufnahmen.json'
ZIEL, SPIEL = -18.5, .9      # LUFS. Mit höchstens 0,9 LU Abweichung nach oben und unten liegen je zwei Stimmen unter 2 LU auseinander.


def befehl(*teile):
    e = subprocess.run([str(t) for t in teile], capture_output=True, text=True)
    if e.returncode:
        raise SystemExit(e.stderr)
    return e


def zeilen():
    return {z['datei']: z for z in json.loads(befehl('node', HIER / 'zeilen.js').stdout)}


def dauer(datei):
    return float(befehl('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', datei).stdout)


def lautheit(datei):
    # Dreimal hintereinander, eine Zeile allein ist für die Messung nach EBU R128 zu kurz.
    text = befehl('ffmpeg', '-nostats', '-i', datei, '-af', 'aloop=2:size=2e9,ebur128', '-f', 'null', '-').stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', text)[-1])


def schreibe(quelle, ziel, filter_davor='anull'):
    """Bringt eine Aufnahme auf die Ziellautheit. Der Begrenzer kostet Lautheit, deshalb in zwei Anläufen."""
    zwischen = ziel.with_suffix('.neu.wav')
    befehl('ffmpeg', '-v', 'error', '-y', '-i', quelle, '-af', filter_davor, '-ac', 1, '-ar', 32000, zwischen)
    neu, plus = ziel.with_suffix('.neu.mp3'), ZIEL - lautheit(zwischen)
    for _ in range(3):
        befehl('ffmpeg', '-v', 'error', '-y', '-i', zwischen, '-af', f'volume={plus:.2f}dB,alimiter=limit=0.8:level=disabled', '-b:a', '96k', neu)
        rest = ZIEL - lautheit(neu)
        if abs(rest) < .3:
            break
        plus += rest
    zwischen.unlink()
    neu.replace(ziel)


def schneiden(roh, namen):
    """Eine Erzeugung mit mehreren Zeilen: geteilt wird an den längsten Pausen."""
    lang = dauer(roh)
    text = befehl('ffmpeg', '-i', roh, '-af', 'silencedetect=noise=-42dB:d=0.12', '-f', 'null', '-').stderr
    ab = [float(x) for x in re.findall(r'silence_start: (-?[\d.]+)', text)]
    bis = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', text)] + [lang]
    innen = sorted((p for p in zip(ab, bis) if p[0] > .3 and p[1] < lang - .3), key=lambda p: p[0] - p[1])
    if len(innen) < len(namen) - 1:
        raise SystemExit(f'Nur {len(innen)} Pausen für {len(namen)} Zeilen gefunden')
    schnitte = sorted(innen[:len(namen) - 1])
    for name, a, b in zip(namen, [0] + [p[1] for p in schnitte], [p[0] for p in schnitte] + [lang]):
        a, b = max(0, a - .05), min(lang, b + .14)
        schreibe(roh, TON / f'{name}.mp3', f'atrim={a}:{b},asetpts=N/SR/TB,silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.04,afade=t=in:d=0.02')
        print(f'{name}: {dauer(TON / f"{name}.mp3"):.2f} s')


def messen(alle):
    """Schreibt das Protokoll, gegen das tests/static/stimmen.test.js Text, Dauer und Lautheit prüft."""
    da = [n for n in alle if (TON / f'{n}.mp3').exists()]
    with ThreadPoolExecutor() as pool:
        werte = list(pool.map(lambda n: (lautheit(TON / f'{n}.mp3'), dauer(TON / f'{n}.mp3')), da))
    PROTOKOLL.write_text('{\n' + ',\n'.join(
        f'  {json.dumps(n)}: ' + json.dumps({'text': alle[n]['text'], 'lufs': round(l, 1), 'dauer': round(d, 2), 'sha256': hashlib.sha256((TON / f'{n}.mp3').read_bytes()).hexdigest()[:16]}, ensure_ascii=False)
        for n, (l, d) in zip(da, werte)) + '\n}\n')
    return {n: l for n, (l, d) in zip(da, werte) if abs(l - ZIEL) > SPIEL}


def hoeren(alle, modell):
    """Erkennt jede Aufnahme mit Whisper und zeigt, wo Gesprochenes und Geschriebenes auseinandergehen."""
    import numpy as np
    import sherpa_onnx
    p = str(Path(modell) / 'base-')
    r = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=p + 'encoder.int8.onnx', decoder=p + 'decoder.int8.onnx', tokens=p + 'tokens.txt', language='de', num_threads=4)
    glatt = lambda s: re.sub(r'[^a-zäöüß ]', '', s.lower())
    for name, z in alle.items():
        roh = subprocess.run(['ffmpeg', '-v', 'error', '-i', TON / f'{name}.mp3', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        s = r.create_stream()
        s.accept_waveform(16000, np.frombuffer(roh, dtype=np.float32))
        r.decode_stream(s)
        gleich = difflib.SequenceMatcher(None, glatt(z['text']), glatt(s.result.text)).ratio()
        if gleich < .95:
            print(f'{gleich:.2f} {name} | {z["text"]} | {s.result.text}')


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    b = p.add_subparsers(dest='was', required=True)
    b.add_parser('offen', help='Zeilen ohne Aufnahme oder mit geändertem Text, je Person')
    s = b.add_parser('schneiden', help='Rohaufnahme teilen und angleichen')
    s.add_argument('roh', type=Path)
    s.add_argument('namen', nargs='+', help='Dateinamen ohne Endung, in der Reihenfolge der Aufnahme')
    b.add_parser('messen', help='alle Aufnahmen messen und das Protokoll schreiben')
    b.add_parser('angleichen', help='was zu laut oder zu leise ist, auf die Ziellautheit bringen')
    h = b.add_parser('hoeren', help='gegen den Text prüfen, braucht sherpa-onnx und numpy')
    h.add_argument('modell', help='Ordner sherpa-onnx-whisper-base')
    o = p.parse_args()
    alle = zeilen()
    if o.was == 'offen':
        stand = json.loads(PROTOKOLL.read_text()) if PROTOKOLL.exists() else {}
        besetzung = json.loads((HIER / 'besetzung.json').read_text())
        for person in dict.fromkeys(z['person'] for z in alle.values()):
            fehlt = [n for n, z in alle.items() if z['person'] == person and (not (TON / f'{n}.mp3').exists() or stand.get(n, {}).get('text') != z['text'])]
            if fehlt:
                rolle = besetzung.get(person)
                print(f'\n{person} · {rolle["stimme"] + " " + rolle["voice_id"] if rolle else "NICHT BESETZT"} · {sum(len(alle[n]["text"]) for n in fehlt)} Zeichen\n{" ".join(fehlt)}')
                print('\n[long pause]\n'.join(alle[n]['text'] for n in fehlt))
    elif o.was == 'schneiden':
        fremd = [n for n in o.namen if n not in alle]
        if fremd:
            raise SystemExit('Keine Zeile im Spiel: ' + ', '.join(fremd))
        schneiden(o.roh, o.namen)
    elif o.was == 'hoeren':
        hoeren(alle, o.modell)
    else:
        daneben = messen(alle)
        if o.was == 'angleichen' and daneben:
            for n in daneben:
                schreibe(TON / f'{n}.mp3', TON / f'{n}.mp3')
            print('Angeglichen: ' + ', '.join(daneben))
            daneben = messen(alle)
        print(f'{len(alle)} Zeilen, Ziel {ZIEL} LUFS. Daneben: ' + (', '.join(f'{n} {l:.1f}' for n, l in daneben.items()) or 'keine'))

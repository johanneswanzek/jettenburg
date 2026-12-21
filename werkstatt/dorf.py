"""Baut die Orts- und Erzähldaten aus dem archivierten Kartenausschnitt und dem Textbuch."""
import argparse
import json
from pathlib import Path
import xml.etree.ElementTree as ET

QUELLEN = Path(__file__).resolve().parent / 'quellen'


def gitter():
    """Die Reihenfolge und die Nummern im Grundmodell hm08 sind Teil des Formats."""
    punkte, flaechen = [], []
    with (QUELLEN / 'form.obj').open(encoding='utf-8') as datei:
        for zeile in datei:
            if zeile.startswith('g helper'):
                break
            if zeile.startswith('v '):
                punkte.append([float(n) for n in zeile.split()[1:4]])
            elif zeile.startswith('f '):
                viereck = [int(n.split('/')[0]) - 1 for n in zeile.split()[1:]]
                if len(viereck) != 4:
                    raise ValueError('hm08 braucht viereckige Flächen')
                flaechen.append(viereck)
    return punkte, flaechen


def dorf():
    buch = json.loads((QUELLEN / 'textbuch.json').read_text(encoding='utf-8'))
    dauer = buch.pop('durations')
    if len(dauer) != len(buch['lines']):
        raise ValueError('Zu jeder Zeile gehört eine Dauer')
    punkte, flaechen = gitter()
    nummern, kopf, dreiecke = {}, [], []
    for flaeche in flaechen:
        if min(punkte[i][1] for i in flaeche) < 5.96:
            continue
        for i in flaeche:
            if i not in nummern:
                nummern[i] = len(nummern)
                x, y, z = punkte[i]
                kopf.extend(round(t * 1000) for t in (x, y - 7.28415, z - .60))
        a, b, c, d = (nummern[i] for i in flaeche)
        dreiecke.extend([a, b, c, c, d, a])
    return dict(buch, heads=kopf, faces=dreiecke, durations=dauer)


def hand():
    import numpy as np
    punkte, flaechen = gitter()
    v, f = np.array(punkte), np.array(flaechen)
    # Gelenk und lokale Achsen anhand der festen Kantenringe von hm08.
    mitte = v[14030:14038].mean(0)
    y = np.array([-.46, 1.04, -.94])
    y /= np.linalg.norm(y)
    x = np.cross(y, v[14014:14022].mean(0) - v[14022:14030].mean(0))
    x /= np.linalg.norm(x)
    pos = (v - mitte) @ np.column_stack([x, y, np.cross(x, y)])
    auswahl = f[(pos[f, 1].max(1) < .25) & (v[f, 0].min(1) > 3.58) & (v[f, 2].min(1) > 1.24)]
    indizes, neu = np.unique(auswahl, return_inverse=True)
    return [np.round(pos[indizes] * 1000).astype(int).ravel().tolist(),
            neu.reshape(-1, 4)[:, [0, 1, 2, 2, 3, 0]].ravel().tolist()]


def kataster():
    def tags(element):
        return {t.get('k'): t.get('v') for t in element.findall('tag')}

    karte = ET.parse(QUELLEN / 'ort.osm')
    punkte, haeuser, baeume, orte, wasser, wege = {}, [], [], [], [], []
    for punkt in karte.findall('node'):
        t = tags(punkt)
        p = [round((float(punkt.get('lon')) - 9.1264) * 73800, 2),
             round((48.502 - float(punkt.get('lat'))) * 111200, 2)]
        punkte[punkt.get('id')] = p
        if t.get('natural') == 'tree':
            baeume.append(p)
        if t.get('amenity') in ('bench', 'fountain'):
            orte.append([*p, t['amenity']])

    breiten = dict(unclassified=4.8, tertiary=5.65, living_street=3.7, residential=4.43,
                   footway=1.39, path=1.37, service=2.65, track=2.54, pedestrian=1.9)
    ignoriert = {'proposed', 'construction', 'steps', 'platform', 'motorway', 'motorway_link', 'trunk', 'trunk_link'}
    for weg in karte.findall('way'):
        t = tags(weg)
        p = [punkte[nd.get('ref')] for nd in weg.findall('nd')]
        if t.get('waterway') == 'stream' and not t.get('tunnel'):
            wasser.append(p)
        art = t.get('highway')
        if art and art not in ignoriert and any(abs(x) < 280 and -220 < z < 356 for x, z in p):
            breite = 1.97 if t.get('access') == 'private' else breiten.get(art, 2.1)
            wege.append([t.get('name', ''), breite, p])
        if 'building' not in t or len(p) < 4 or p[0] != p[-1]:
            continue
        ring = p[:-1]
        cx, cz = (sum(achse) / len(ring) for achse in zip(*ring))
        if not (-245 < cx < 253 and -202 < cz < 365):
            continue
        flaeche = sum(x*b - z*a for (x, z), (a, b) in zip(ring, ring[1:] + ring[:1])) / 2
        if abs(flaeche) < 4:
            continue
        if flaeche < 0:
            ring.reverse()
        adresse = (t.get('addr:street', '') + ' ' + t.get('addr:housenumber', '')).strip()
        haeuser.append([int(weg.get('id')), t['building'], adresse or t.get('name', '').strip(), ring])
    return dict(buildings=haeuser, trees=baeume, poi=orte, streams=wasser, roads=wege)


BAUPLAN = {
    'dorf': (dorf, 'const D='),
    'hand': (hand, 'const HAND='),
    # Der historische Export hat genau einen Windows-Zeilenumbruch.
    'kataster': (kataster, '// © OpenStreetMap-Mitwirkende, ODbL 1.0, https://www.openstreetmap.org/copyright\r\nconst KAT='),
}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('teil', choices=BAUPLAN)
    parser.add_argument('ziel', type=Path, help='Ausgabeordner für die neue Datei')
    args = parser.parse_args()
    bauen, anfang = BAUPLAN[args.teil]
    text = anfang + json.dumps(bauen(), separators=(',', ':'), ensure_ascii=False) + ';'
    args.ziel.mkdir(exist_ok=True, parents=True)
    with (args.ziel / (args.teil + '.js')).open('x', encoding='utf-8', newline='\n') as datei:
        datei.write(text)

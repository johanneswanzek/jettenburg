"""Baut die Orts- und Erzähldaten aus dem archivierten Kartenausschnitt und dem Textbuch."""
import argparse
import json
from pathlib import Path
import xml.etree.ElementTree as ET

QUELLEN = Path(__file__).resolve().parent / 'quellen'


def dorf():
    buch = json.loads((QUELLEN / 'textbuch.json').read_text(encoding='utf-8'))
    dauer = buch.pop('durations')
    if len(dauer) != len(buch['lines']):
        raise ValueError('Zu jeder Zeile gehört eine Dauer')
    return dict(buch, durations=dauer)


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

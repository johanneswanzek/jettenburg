"""Reduziert einen OSM-Kartenausschnitt auf die Eingaben für kataster.js."""
import argparse
import xml.etree.ElementTree as ET
from pathlib import Path


def auszug(quelle, ziel):
    karte = ET.parse(quelle).getroot()
    kopf = ('version', 'copyright', 'attribution', 'license')
    klein = ET.Element('osm', {k: karte.attrib[k] for k in kopf if k in karte.attrib})
    if karte.find('bounds') is not None:
        klein.append(karte.find('bounds'))
    wege = []
    referenzen = set()
    for weg in karte.findall('way'):
        tags = {t.get('k'): t.get('v') for t in weg.findall('tag')}
        if not ('building' in tags or 'highway' in tags or tags.get('waterway') == 'stream'):
            continue
        neu = ET.Element('way', id=weg.attrib['id'])
        for nd in weg.findall('nd'):
            referenzen.add(nd.attrib['ref'])
            neu.append(nd)
        for k in ('building', 'highway', 'waterway', 'name', 'access', 'addr:street', 'addr:housenumber', 'tunnel'):
            if k in tags:
                ET.SubElement(neu, 'tag', k=k, v=tags[k])
        wege.append(neu)
    for punkt in karte.findall('node'):
        tags = [t for t in punkt.findall('tag') if (t.get('k'), t.get('v')) in {
            ('natural', 'tree'), ('amenity', 'bench'), ('amenity', 'fountain')}]
        if tags or punkt.get('id') in referenzen:
            neu = ET.SubElement(klein, 'node', {k: punkt.attrib[k] for k in ('id', 'lat', 'lon')})
            neu.extend(tags)
    klein.extend(wege)
    ET.indent(klein)
    with ziel.open('xb') as datei:
        ET.ElementTree(klein).write(datei, encoding='utf-8', xml_declaration=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('quelle', type=Path)
    parser.add_argument('ziel', type=Path)
    args = parser.parse_args()
    auszug(args.quelle, args.ziel)

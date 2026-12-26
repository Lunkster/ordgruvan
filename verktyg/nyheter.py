#!/usr/bin/env python3
"""Gör om Obsidian-anteckningen Ordgruvan - Nyheter.md till data/nyheter.json för appen (i-knappen i toppen).
Tar bara med dagarna (## ÅÅÅÅ-MM-DD) och deras punkter – inte frontmatter, inledning eller punkter som börjar med "Admin:".
Kör: python3 verktyg/nyheter.py (från repots rot). Efter THT:s skript med samma namn."""
import json, os, re
HEM = os.path.expanduser('~')
KALLA = os.environ.get('NYHETER_KALLA', f'{HEM}/Dropbox/Projekt/Obsidian/Projekt/Ordgruvan/Ordgruvan - Nyheter.md')
MAL = os.environ.get('NYHETER_MAL', f'{HEM}/Dokument/Claude/ordspel/kod/ordgruvan/data/nyheter.json')
dagar, dag = [], None
for rad in open(KALLA, encoding='utf-8'):
    rad = rad.rstrip('\n')
    m = re.match(r'^## (\d{4}-\d{2}-\d{2})\s*$', rad)
    if m:
        dag = {'datum': m.group(1), 'punkter': []}; dagar.append(dag); continue
    if rad.startswith('---') or rad.startswith('#'):
        dag = None; continue
    if dag is not None and rad.startswith('- ') and rad[2:].strip():
        text = rad[2:].strip()
        dag['punkter'].append(None if re.match(r'^\**Admin:', text) else text)   # Admin-punkter visas inte i appen
    elif dag is not None and rad.startswith('  ') and dag['punkter'] and dag['punkter'][-1] is not None:
        dag['punkter'][-1] += ' ' + rad.strip()
def version(t):   # punktens första (lägsta) version – den där nyheten kom
    vs = re.findall(r'v(\d+)\.(\d+)\.(\d+)', t)
    return min((tuple(map(int, v)) for v in vs), default=(0, 0, 0))
for d in dagar: d['punkter'] = sorted([x for x in d['punkter'] if x], key=version, reverse=True)   # senaste först inom dagen
dagar = [d for d in dagar if d['punkter']]
json.dump(dagar, open(MAL, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'{len(dagar)} dagar, {sum(len(d["punkter"]) for d in dagar)} punkter → {MAL}')

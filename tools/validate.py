"""Check data/people.json and data/institutions.json for consistency.
Usage: python3 tools/validate.py"""
import json, os, sys
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
inst = json.load(open(os.path.join(root, 'institutions.json'), encoding='utf-8'))
people = json.load(open(os.path.join(root, 'people.json'), encoding='utf-8'))
errs = []
iids = [i['id'] for i in inst]
pids = [p['id'] for p in people]
if len(iids) != len(set(iids)): errs.append('duplicate institution id')
if len(pids) != len(set(pids)): errs.append('duplicate person id')
for i in inst:
    for k in ('id', 'name', 'type', 'city', 'country', 'lat', 'lng'):
        if i.get(k) in (None, ''): errs.append(f'institution {i.get("id")}: missing {k}')
    if not (-90 <= i['lat'] <= 90 and -180 <= i['lng'] <= 180): errs.append(f'institution {i["id"]}: bad coordinates')
used = {p['institution'] for p in people if p.get('institution')}
for p in people:
    if not p.get('name'): errs.append(f'person {p.get("id")}: missing name')
    if p.get('institution') and p['institution'] not in iids: errs.append(f'person {p["id"]}: unknown institution {p["institution"]}')
for i in iids:
    if i not in used: print('note: institution with no people:', i)
print(f'{len(people)} people, {len(inst)} institutions, {len(used)} in use')
if errs: print('\n'.join(errs)); sys.exit(1)
print('OK')

import sys,json,re,collections,openpyxl
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from geo_seed import GEO,ALIAS
wb=openpyxl.load_workbook(sys.argv[1],data_only=True); out=sys.argv[2]
def slug(s): return re.sub(r'[^a-z0-9]+','-',s.lower().replace('ö','o').replace('ü','u').replace('ä','a').replace('å','a').replace('é','e').replace('ł','l').replace('ç','c').replace('ó','o').replace('à','a').replace('’','')).strip('-')
def canon(a):
    if not a: return None
    a=ALIAS.get(a,a)
    assert a in GEO,a
    return a
ev=collections.defaultdict(list)
for r in wb['Historical Evidence'].iter_rows(min_row=4,values_only=True):
    if not r[1]: continue
    ev[r[1]].append(dict(series=r[2],year=r[3],role=r[4],affiliationAtSource=r[5],source=r[6]))
fut=collections.defaultdict(list)
for r in wb['Future 2027'].iter_rows(min_row=4,values_only=True):
    if r[0]: fut[r[0]].append(dict(series=r[1],year=r[2],role=r[3],source=r[5]))
people=[];used=collections.Counter()
seen=set()
for r in wb['Researcher Summary'].iter_rows(min_row=4,values_only=True):
    if not r[0]: continue
    name=r[0];seen.add(name)
    aff=r[1] or next((e['affiliationAtSource'] for e in sorted(ev[name],key=lambda e:-e['year']) if e['affiliationAtSource']),None)
    inst=canon(aff)
    p=dict(id=slug(name),name=name,institution=slug(inst) if inst else None,affiliationAsListed=aff,
      stats=dict(editions=r[2],series=r[3],latestYear=r[4],keynotes=r[5],organizerRoles=r[6]),
      events=sorted(ev[name],key=lambda e:(-e['year'],e['series'])),announced2027=fut.get(name,[]),
      source="BiotroNiS database v2 (preliminary)")
    people.append(p)
    if inst: used[inst]+=1
for name,f in fut.items():
    if name not in seen:
        people.append(dict(id=slug(name),name=name,institution=None,affiliationAsListed=None,stats=None,events=[],announced2027=f,source="BiotroNiS database v2 (preliminary), 2027 announcements"))

MERGE={"Stephanie Lacour":"Stéphanie Lacour","Christopher Bettinger":"Christopher J. Bettinger","Ellis Fan-Chuin Meng":"Ellis Meng","Mustafeez Bashir Shah":"Mustafeez Shah","Peder S. Olofsson":"Peder Olofsson"}
by={p['name']:p for p in people}
for a,b in MERGE.items():
    A,B=by.pop(a),by[b]
    B['events']=sorted(A['events']+B['events'],key=lambda e:(-e['year'],e['series']))
    B['announced2027']+=A['announced2027']
    B['alsoListedAs']=[a]
    sa,sb=A['stats'],B['stats']
    B['stats']=dict(editions=len({(e['series'],e['year']) for e in B['events']}),series=len({e['series'] for e in B['events']}),latestYear=max(sa['latestYear'],sb['latestYear']),keynotes=sa['keynotes']+sb['keynotes'],organizerRoles=sa['organizerRoles']+sb['organizerRoles'])
    newer=A if sa['latestYear']>sb['latestYear'] and A['institution'] else B
    if not B['institution'] or newer is A:
        if B['institution']: used[[k for k in GEO if slug(k)==B['institution']][0]]-=1
        B['institution'],B['affiliationAsListed']=A['institution'],A['affiliationAsListed']
    elif A['institution']: used[[k for k in GEO if slug(k)==A['institution']][0]]-=1
people=list(by.values())
c=collections.Counter(p["id"] for p in people); assert not [k for k,v in c.items() if v>1]
insts=[]
for n,(city,country,lat,lng,typ,conf) in sorted(GEO.items()):
    if used[n]==0: continue
    insts.append(dict(id=slug(n),name=n,type=typ,city=city,country=country,lat=lat,lng=lng,locationPrecision="campus/city" if conf=="ok" else "approximate (city)"))
json.dump(insts,open(out+'/institutions.json','w'),ensure_ascii=False,indent=1)
json.dump(people,open(out+'/people.json','w'),ensure_ascii=False,indent=1)
print(len(insts),len(people),sum(1 for p in people if p['institution']),len(set(i['country'] for i in insts)))

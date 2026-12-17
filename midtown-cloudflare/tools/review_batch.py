"""Offline editorial preflight; does not validate facts or psychometrics."""
import argparse,csv,re,unicodedata,collections
from difflib import SequenceMatcher

def norm(s):return ' '.join(re.findall(r'\w+',unicodedata.normalize('NFKC',s or '').casefold()))
def read(p):
    with open(p,encoding='utf-8-sig',newline='') as f:return list(csv.DictReader(f))
p=argparse.ArgumentParser();p.add_argument('candidate');p.add_argument('--bank');a=p.parse_args(); candidates=read(a.candidate);prev=read(a.bank) if a.bank else [];counts=collections.Counter(); flags=0
for i,r in enumerate(candidates,2):
    stem=norm(r.get('question',''));concept=norm(r.get('concept','')); issues=[];counts[r.get('difficulty','')]+=1
    missing=[k for k in ('collection','topic','difficulty','question','a','b','c','d','correct','explanation','source','concept','cognitive_demand','distractor_rationale','verification_note') if not r.get(k,'').strip()]
    if missing:issues.append('missing: '+', '.join(missing))
    opts=[r.get(k,'') for k in 'abcd'];correct=r.get('correct','').upper()
    if correct not in ('A','B','C','D') or len(set(map(norm,opts)))!=4:issues.append('invalid key or nonunique options')
    if len(r.get('question',''))>180 or any(len(o)>65 for o in opts) or len(r.get('explanation',''))>180:issues.append('TV length review')
    if min(map(len,opts),default=0)>0 and max(map(len,opts))>2.5*min(map(len,opts)):issues.append('option length asymmetry')
    for old in prev:
        o=norm(old.get('question',''));oc=norm(old.get('concept',''));ref=old.get('id') or old.get('question','')[:50]
        if stem and (stem==o or SequenceMatcher(None,stem,o).ratio()>=.84 or len(set(stem.split())&set(o.split()))/max(1,len(set(stem.split())|set(o.split())))>=.72):issues.append(f'lexical duplicate review: {ref}');break
        if concept and oc==concept:issues.append(f'concept already used: {ref}');break
    if issues:flags+=1;print(f'Row {i} [{r.get("id","")}]: '+ '; '.join(issues))
    prev.append(r)
print(f'{len(candidates)} candidates; {flags} with flags; tier counts {dict(counts)}. No factual or psychometric verification performed.')

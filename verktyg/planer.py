import random, sys, json
from multiprocessing import Pool
words = open(sys.argv[1], encoding='utf-8').read().split('\n')
WS = set(words)
PRE = set()
for w in words:
    for k in range(1, len(w)): PRE.add(w[:k])
# Swedish letter weights (roughly text frequency, rare letters trimmed)
W = dict(a=9.4,b=1.5,d=4.5,e=10.1,f=2.0,g=2.9,h=2.1,i=5.8,j=0.6,k=3.1,l=5.3,m=3.5,n=8.5,o=4.5,p=1.8,r=8.4,s=6.6,t=7.7,u=1.9,v=2.4,y=0.7,å=1.3,ä=1.8,ö=1.3,c=0.3,x=0.15)
# v0.4.0: bokstäver med höga poäng i svenska Wordfeud väljs mer sällan (Henrik: för många dubbla ö, h, f, ä)
WF = dict(a=1,b=4,c=10,d=1,e=1,f=3,g=2,h=2,i=1,j=7,k=2,l=1,m=2,n=1,o=2,p=4,r=1,s=1,t=1,u=4,v=3,x=8,y=7,å=4,ä=3,ö=4)
VIKT = {1: 1.0, 2: 0.8, 3: 0.5, 4: 0.45, 7: 0.25, 8: 0.2, 10: 0.2}
W = {c: w * VIKT[WF[c]] for c, w in W.items()}
HARD = set(c for c in WF if WF[c] >= 3) | {'h'}   # svåra: högst en av varje, högst tre per plan
LET, WT = list(W), list(W.values())
VOW = set('aeiouyåäö')
NB = [[j for j in range(16) if j != i and abs(j//4-i//4) <= 1 and abs(j%4-i%4) <= 1] for i in range(16)]
# balans (v0.2.0): varje 2x2-ruta har 1–2 vokaler, varje konsonant har en vokalgranne
# och samma bokstav står aldrig bredvid sig själv
WIN = [[r*4+c, r*4+c+1, r*4+c+4, r*4+c+5] for r in range(3) for c in range(3)]
def balanced(b):
    v = [c in VOW for c in b]
    if any(not 1 <= sum(v[i] for i in w) <= 2 for w in WIN): return False
    if any(not v[i] and not any(v[j] for j in NB[i]) for i in range(16)): return False
    return not any(b[i] == b[j] for i in range(16) for j in NB[i])
def arrange(b, r):
    for _ in range(400):
        r.shuffle(b)
        if balanced(b): return b
def solve(b):
    found = {}
    def dfs(i, s, used, path):
        s += b[i]
        if s not in PRE and s not in WS: return
        used |= 1 << i; path = path + (i,)
        if len(s) >= 4 and s in WS and s not in found: found[s] = path
        if s in PRE:
            for j in NB[i]:
                if not used >> j & 1: dfs(j, s, used, path)
    for i in range(16): dfs(i, '', 0, ())
    return found
def make(seed):
    r = random.Random(seed * 7919 + 13)
    while True:
        b = r.choices(LET, WT, k=16)
        v = sum(c in VOW for c in b)
        if not 5 <= v <= 7: continue
        if any(b.count(c) > (3 if c in 'ae' else 2) for c in set(b)): continue
        if b.count('c') + b.count('x') + b.count('j') + b.count('y') > 1: continue
        if any(b.count(c) > 1 for c in HARD) or sum(c in HARD for c in b) > 3: continue
        if any(b.count(c) > 2 for c in 'gkmo'): continue
        if not arrange(b, r): continue
        f = solve(b)
        if len(f) < 40 or max(map(len, f)) < 7: continue
        # yellow cell: used by 15–45% of words, prefer consonants
        cand = []
        for i in range(16):
            n = sum(i in p for p in f.values())
            if 0.15 <= n / len(f) <= 0.45: cand.append((b[i] in VOW, r.random(), i))
        if not cand: continue
        y = sorted(cand)[0][2]
        return ''.join(b), y, sorted(f)
if __name__ == '__main__':
    N = int(sys.argv[2])
    with Pool() as p: res = p.map(make, range(1, N + 1), chunksize=50)
    used = set(); counts = []
    for b, y, f in res: used.update(f); counts.append(len(f))
    json.dump([[b, y] for b, y, f in res], open(sys.argv[3], 'w'), ensure_ascii=False, separators=(',', ':'))
    open(sys.argv[4], 'w', encoding='utf-8').write('\n'.join(sorted(used)))
    counts.sort(); print('boards', N, 'words min/median/max', counts[0], counts[N//2], counts[-1], 'dict', len(used))

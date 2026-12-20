import re, sys
aff, dic, out, freqf = sys.argv[1:5]
# Frekvenslista (hermitdave/FrequencyWords, OpenSubtitles): poster utan böjningsflaggor är ofta ortnamn och skräp,
# så de tas bara med om de förekommer minst MINFREQ gånger.
MINFREQ = 20
FREQ = {}
for l in open(freqf, encoding='utf-8'):
    w, _, c = l.strip().partition(' ')
    if c.isdigit(): FREQ[w] = int(c)
rules = {}  # flag -> list of (strip, add, addflags, regex)
lines = open(aff, encoding='utf-8').read().split('\n')
i = 0
while i < len(lines):
    p = lines[i].split()
    if len(p) >= 4 and p[0] == 'SFX' and p[2] in 'YN' and p[3].isdigit():
        flag, n = p[1], int(p[3])
        lst = []
        for j in range(1, n + 1):
            q = lines[i + j].split()
            strip = '' if q[2] == '0' else q[2]
            add = q[3]
            af = ''
            if '/' in add:
                add, af = add.split('/', 1)
            if add == '0': add = ''
            cond = q[4] if len(q) > 4 else '.'
            lst.append((strip, add, af, re.compile('(?:' + cond + ')$')))
        rules.setdefault(flag, []).extend(lst)
        i += n + 1
    else:
        i += 1
NEED, ONLYC, FORB = '¤', 'Z', '%'
ok = re.compile('^[a-zåäö]+$')
words = set()
def apply(w, flags, depth):
    res = []
    for f in flags:
        for strip, add, af, rx in rules.get(f, []):
            if strip and not w.endswith(strip): continue
            if not rx.search(w): continue
            nw = (w[:-len(strip)] if strip else w) + add
            res.append((nw, af))
            if af and depth == 0:
                res.extend(apply(nw, af, 1))
    return res
for line in open(dic, encoding='utf-8').read().split('\n')[1:]:
    line = line.strip()
    if not line: continue
    w, _, fl = line.partition('/')
    if not ok.match(w): continue  # skips proper nouns, hyphens, abbreviations
    if FORB in fl or ONLYC in fl or '!' in fl: continue  # ! = NOSUGGEST (ofta svordomar/kränkande)
    if not fl and FREQ.get(w, 0) < MINFREQ: continue
    if NEED not in fl: words.add(w)
    for nw, af in apply(w, fl, 0):
        if ONLYC in af or NEED in af: continue
        if ok.match(nw): words.add(nw)
ws = sorted(x for x in words if 3 <= len(x) <= 16)
open(out, 'w', encoding='utf-8').write('\n'.join(ws))
print(len(ws))

#!/usr/bin/env python3
"""
Extrae del Weimar Jazz Database (WJazzD 2.1, 456 solos transcriptos de grabaciones reales; ODbL 1.0) las estadísticas
que usa la app en «Vocabulario → Lo que tocan los maestros»: células de cuatro y cinco corcheas más frecuentes por tipo de
acorde, hacia dónde caen las frases al cambiar de acorde, tamaño de los intervalos y largo y arranque de las frases.

Uso:  python3 tools/wjd/extraer.py /ruta/a/wjazzd.db > src/content/corpusReal.ts
La base se baja del proyecto Jazzomat (https://jazzomat.hfm-weimar.de/dbformat/dboverview.html). Sólo se guardan conteos y
células cortas (4–5 notas) que aparecen en muchos solos de muchos intérpretes: no se copia ningún solo ni ninguna frase.
"""
import collections, json, re, sqlite3, statistics, sys

DB = sys.argv[1]
c = sqlite3.connect(DB)
solos = {r[0]: dict(performer=r[1], instrument=r[2], sig=r[3]) for r in c.execute('select melid,performer,instrument,signature from solo_info')}
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
DEG = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7']


def parse(sym):
    if not sym or sym == 'NC':
        return None
    m = re.match(r'^([A-G])([#b]?)(.*)$', sym)
    if not m:
        return None
    root = (NOTE[m.group(1)] + (1 if m.group(2) == '#' else -1 if m.group(2) == 'b' else 0)) % 12
    rest = m.group(3).split('/')[0]
    if rest.startswith('sus') or (rest.startswith('+') and 'j7' in rest):
        return None
    if rest.startswith('o'):
        q = 'dim'
    elif rest.startswith('m7b5'):
        q = 'hdim'
    elif rest.startswith('-'):
        q = 'min'
    elif rest.startswith('j7') or rest in ('', '6', '69') or rest.startswith('6'):
        q = 'maj'
    elif rest.startswith('7') or rest.startswith('+7'):
        q = 'alt' if any(t in rest for t in ('alt', '9b', '9#', '+7', '13b')) else 'dom'
    else:
        return None
    return root, q


events = []  # (melid, {e: (pitch, chord)})
for melid, info in solos.items():
    if info['sig'] != '4/4':
        continue
    beats = c.execute('select bar,beat,chord from beats where melid=? order by beatid', (melid,)).fetchall()
    chord_at, cur = {}, None
    for bar, beat, ch in beats:
        if ch:
            cur = parse(ch)
        chord_at[(bar, beat)] = cur
    ev = {}
    for bar, beat, tatum, div, p in c.execute('select bar,beat,tatum,division,pitch from melody where melid=? order by eventid', (melid,)):
        pos = (tatum - 1) * 2 / div
        if pos != int(pos):
            continue
        ev[bar * 8 + (beat - 1) * 2 + int(pos)] = (int(p), chord_at.get((bar, beat)))
    events.append((melid, ev))

tp = lambda m: solos[m]['instrument'] in ('tp', 'cor')
n_solos = len(events)
n_tp = sum(1 for m, _ in events if tp(m))

# 1) células de 4 y 5 corcheas seguidas dentro de un mismo acorde
cells = {4: collections.defaultdict(set), 5: collections.defaultdict(set)}
for melid, ev in events:
    es = sorted(ev)
    i = 0
    while i < len(es):
        j = i
        while j + 1 < len(es) and es[j + 1] == es[j] + 1:
            j += 1
        chain = es[i:j + 1]
        for L in (4, 5):
            for s in range(len(chain) - L + 1):
                win = chain[s:s + L]
                chs = [ev[e][1] for e in win]
                if any(ch is None for ch in chs) or len(set(chs)) != 1:
                    continue
                root, q = chs[0]
                ps = [ev[e][0] for e in win]
                ints = tuple(ps[k + 1] - ps[k] for k in range(L - 1))
                if max(abs(x) for x in ints) > 9 or any(x == 0 for x in ints):
                    continue
                cells[L][(q, (ps[0] - root) % 12, ints)].add(melid)
        i = j + 1


def top_cells(L, q, n, minsolos):
    rows = []
    for (cq, d0, ints), ms in cells[L].items():
        if cq != q or len(ms) < minsolos:
            continue
        perf = {solos[x]['performer'] for x in ms}
        deg = [d0]
        for d in ints:
            deg.append((deg[-1] + d) % 12)
        rows.append(dict(q=q, grados=[DEG[d] for d in deg], pcs=deg, ints=list(ints), solos=len(ms), interpretes=len(perf), trompeta=sum(1 for x in ms if tp(x))))
    rows.sort(key=lambda r: (-r['solos'], -r['interpretes']))
    return rows[:n]


celulas = []
for L, plan in ((4, {'maj': (8, 10), 'min': (8, 10), 'dom': (8, 10), 'hdim': (4, 3), 'alt': (4, 3)}), (5, {'maj': (5, 6), 'min': (5, 6), 'dom': (5, 6)})):
    for q, (n, mn) in plan.items():
        for r in top_cells(L, q, n, mn):
            r['largo'] = L
            celulas.append(r)

# 2) a qué grado cae la primera nota de un acorde nuevo (cuando entra en su tiempo fuerte)
cae = collections.defaultdict(collections.Counter)
salto = collections.Counter()
for melid, ev in events:
    for e, (p, ch) in ev.items():
        prev = ev.get(e - 1)
        if ch is None or not prev or prev[1] is None or prev[1] == ch or e % 2 != 0:
            continue
        root, q = ch
        cae[q][(p - root) % 12] += 1
        d = abs(p - prev[0])
        salto['0' if d == 0 else '1' if d == 1 else '2' if d == 2 else '3-4' if d <= 4 else '5+'] += 1
llegada = {}
for q, cnt in cae.items():
    tot = sum(cnt.values())
    if tot >= 150:
        llegada[q] = dict(total=tot, grados=[[DEG[d], round(100 * n / tot, 1)] for d, n in cnt.most_common(6)])
tots = sum(salto.values())
salto_pct = {k: round(100 * v / tots, 1) for k, v in salto.items()}

# 3) tamaño de los intervalos entre corcheas seguidas (todos / trompeta)
def hist(filtro):
    h = collections.Counter()
    for melid, ev in events:
        if not filtro(melid):
            continue
        es = sorted(ev)
        for a, b in zip(es, es[1:]):
            if b == a + 1:
                d = abs(ev[b][0] - ev[a][0])
                h['0' if d == 0 else '1-2' if d <= 2 else '3-4' if d <= 4 else '5-7' if d <= 7 else '8+'] += 1
    t = sum(h.values())
    return {k: round(100 * h[k] / t, 1) for k in ('0', '1-2', '3-4', '5-7', '8+')}, t


intervalos_todos, n_int = hist(lambda m: True)
intervalos_tp, n_int_tp = hist(tp)

# 4) frases: cuántas notas y desde qué corchea arrancan
def frases(filtro):
    largos, fase = [], collections.Counter()
    for melid, ev in events:
        if not filtro(melid):
            continue
        rows = c.execute("select start,end from sections where melid=? and type='PHRASE'", (melid,)).fetchall()
        notas = c.execute('select bar,beat,tatum,division from melody where melid=? order by eventid', (melid,)).fetchall()
        for s, e in rows:
            largos.append(e - s + 1)
            if 0 <= s < len(notas):
                bar, beat, tatum, div = notas[s]
                pos = (tatum - 1) * 2 / div
                if pos == int(pos):
                    fase['contra' if int(pos) % 2 else 'tiempo'] += 1
    t = sum(fase.values())
    return dict(frases=len(largos), mediana=statistics.median(largos), p25=sorted(largos)[len(largos) // 4], p75=sorted(largos)[3 * len(largos) // 4],
                contratiempo=round(100 * fase['contra'] / t, 1)), len(largos)


frases_todos, _ = frases(lambda m: True)
frases_tp, _ = frases(tp)

# 5) quiénes aportan (trompeta y corneta)
quienes = collections.Counter(solos[m]['performer'] for m, _ in events if tp(m))
estilos = dict(c.execute("select style,count(*) from solo_info where instrument in ('tp','cor') group by 1").fetchall())

out = dict(
    fuente='Weimar Jazz Database (WJazzD) 2.1',
    solos=n_solos, solosTrompeta=n_tp,
    interpretesTrompeta=[[k, v] for k, v in quienes.most_common(14)],
    estilosTrompeta=estilos,
    celulas=celulas, llegada=llegada, saltoEntreAcordes=salto_pct,
    intervalos=dict(todos=intervalos_todos, trompeta=intervalos_tp, n=n_int, nTrompeta=n_int_tp),
    frases=dict(todos=frases_todos, trompeta=frases_tp),
)
print('/* Generado por tools/wjd/extraer.py a partir del Weimar Jazz Database (ODbL 1.0). No editar a mano. */')
print("export const CORPUS = " + json.dumps(out, ensure_ascii=False, indent=1) + ' as const;')

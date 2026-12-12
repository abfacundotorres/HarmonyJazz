#!/usr/bin/env python3
"""
Extrae del Weimar Jazz Database (WJazzD 2.1, ODbL 1.0) frases reales cortas (6–24 notas, hasta 4 compases, en corcheas)
que cruzan un cambio de acorde típico (ii–V, ii–V–I, ii–V menor, cadena de dominantes), con su acorde compás a compás.

Uso:  python3 tools/wjd/frases.py /ruta/a/wjazzd.db > src/content/frasesReales.ts
Criterio: se prefieren las de trompeta o corneta, las que llegan a una nota del acorde y las que se mueven sobre todo por grado
conjunto; máximo dos por intérprete y tipo de cadencia. Se guardan como citas cortas, con el solo de origen (melid de WJazzD).
"""
import collections, json, re, sqlite3, sys

DB = sys.argv[1]
c = sqlite3.connect(DB)
solos = {r[0]: dict(perf=r[1], inst=r[2], sig=r[3], tempo=r[4]) for r in c.execute('select melid,performer,instrument,signature,avgtempo from solo_info')}
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
INST = {'tp': 'trompeta', 'cor': 'corneta', 'as': 'saxo alto', 'ts': 'saxo tenor', 'bs': 'saxo barítono', 'tb': 'trombón', 'ss': 'saxo soprano', 'cl': 'clarinete', 'p': 'piano', 'vib': 'vibráfono', 'g': 'guitarra'}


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
    return root, q, sym


def app_symbol(sym):
    """Cifrado de WJazzD → cifrado de la app."""
    m = re.match(r'^([A-G][#b]?)(.*)$', sym.split('/')[0])
    root, rest = m.group(1), m.group(2)
    if rest.startswith('m7b5'):
        return root + 'm7b5'
    if rest.startswith('o'):
        return root + 'dim7'
    if rest.startswith('-j7') or rest.startswith('-^'):
        return root + 'mMaj7'
    if rest.startswith('-6'):
        return root + 'm6'
    if rest.startswith('-'):
        return root + 'm7'
    if rest.startswith('j7'):
        return root + ('maj7#11' if '#11' in rest else 'maj7')
    if rest in ('', '6', '69') or rest.startswith('6'):
        return root + '6'
    if rest.startswith('+7'):
        return root + '7#5'
    if 'alt' in rest or '9#' in rest or '#9' in rest:
        return root + '7alt'
    if '9b' in rest or 'b9' in rest:
        return root + ('7b9b13' if '13' in rest else '7b9')
    if '#11' in rest or '11#' in rest:
        return root + '7#11'
    return root + '7'


solos_ok = {m: s for m, s in solos.items() if s['sig'] == '4/4'}
cands = []
for melid in solos_ok:
    beats = c.execute('select bar,beat,chord from beats where melid=? order by beatid', (melid,)).fetchall()
    cur, chord_at = None, {}
    for bar, beat, ch in beats:
        if ch:
            cur = parse(ch)
        chord_at[(bar, beat)] = cur
    notes = c.execute('select bar,beat,tatum,division,pitch from melody where melid=? order by eventid', (melid,)).fetchall()
    for a, b in c.execute("select start,end from sections where melid=? and type='PHRASE' order by start", (melid,)).fetchall():
        ph = notes[a:b + 1]
        if not 6 <= len(ph) <= 24:
            continue
        ev, ok = [], True
        for bar, beat, tat, div, p in ph:
            pos = (tat - 1) / div
            if abs(pos) < 1e-9:
                q = 0
            elif abs(pos - 0.5) < 1e-9 or (div == 3 and tat == 3):
                q = 1
            else:
                ok = False
                break
            ev.append((bar * 8 + (beat - 1) * 2 + q, int(p), bar))
        if not ok:
            continue
        es = [x[0] for x in ev]
        if len(set(es)) != len(es) or es != sorted(es):
            continue
        b0, b1 = ev[0][2], ev[-1][2]
        ps = [x[1] for x in ev]
        if max(y - x for x, y in zip(es, es[1:])) > 4:
            continue
        if b1 - b0 > 3 or max(ps) - min(ps) > 19 or max(abs(y - x) for x, y in zip(ps, ps[1:])) > 12 or len(set(ps)) < 4:
            continue
        chords, bad = [], False
        for bar in range(b0, b1 + 1):
            row = [chord_at.get((bar, k)) for k in (1, 2, 3, 4)]
            if any(r is None for r in row) or row[0] != row[1] or row[2] != row[3]:
                bad = True
                break
            chords.append((row[0], row[2]))
        if bad:
            continue
        flat = []
        for x, y in chords:
            if not flat or flat[-1][2] != x[2]:
                flat.append(x)
            if y[2] != flat[-1][2]:
                flat.append(y)
        if len(flat) < 2:
            continue
        cands.append(dict(melid=melid, ev=ev, b0=b0, b1=b1, chords=chords, flat=flat))

TONES = {'min': [0, 3, 7, 10], 'dom': [0, 4, 7, 10], 'maj': [0, 4, 7, 9, 11], 'hdim': [0, 3, 6, 10], 'alt': [0, 4, 8, 10, 1, 3, 6], 'dim': [0, 3, 6, 9]}


def kind(fl):
    qs, rs = [f[1] for f in fl], [f[0] for f in fl]
    for i in range(len(fl) - 1):
        if qs[i] == 'min' and qs[i + 1] in ('dom', 'alt') and (rs[i + 1] - rs[i]) % 12 == 5:
            if i + 2 < len(fl) and qs[i + 2] == 'maj' and (rs[i + 2] - rs[i + 1]) % 12 == 5:
                return 'iiVI', rs[i + 2]
            if i + 2 < len(fl) and qs[i + 2] == 'min' and (rs[i + 2] - rs[i + 1]) % 12 == 5:
                return 'iiVi', rs[i + 2]
            return 'iiV', (rs[i + 1] + 5) % 12
        if qs[i] == 'hdim' and qs[i + 1] in ('dom', 'alt') and (rs[i + 1] - rs[i]) % 12 == 5:
            return 'iiVm', (rs[i + 1] + 5) % 12
    if all(q in ('dom', 'alt') for q in qs):
        return 'dom', rs[-1]
    return None, 0


def chord_at_note(o, e):
    x, y = o['chords'][e // 8 - o['b0']]
    return x if (e % 8) // 4 == 0 else y


rows = []
for o in cands:
    k, tonic = kind(o['flat'])
    if not k:
        continue
    es = [x[0] for x in o['ev']]
    if len(es) / (es[-1] - es[0] + 1) < 0.65:
        continue  # demasiados silencios: no es una frase continua
    por_acorde = collections.Counter(chord_at_note(o, e)[2] for e in es)
    if sum(1 for v in por_acorde.values() if v >= 2) < 2:
        continue  # tiene que tocar sobre al menos dos acordes distintos
    ps = [x[1] for x in o['ev']]
    steps = sum(1 for a, b in zip(ps, ps[1:]) if abs(b - a) <= 2) / (len(ps) - 1)
    last = chord_at_note(o, o['ev'][-1][0])
    end_ok = (ps[-1] - last[0]) % 12 in TONES[last[1]]
    tp = solos[o['melid']]['inst'] in ('tp', 'cor')
    rows.append((k, tonic, (3 if tp else 0) + (2 if end_ok else 0) + steps + (1 if 8 <= len(ps) <= 14 else 0), o))
rows.sort(key=lambda r: -r[2])
quota = {'iiV': 10, 'iiVI': 8, 'iiVm': 6, 'iiVi': 3, 'dom': 4}
NOMBRE = {
    'iiV': 'ii–V mayor', 'iiVI': 'ii–V–I mayor', 'iiVm': 'ii–V menor (ii semidisminuido)', 'iiVi': 'ii–V–i menor', 'dom': 'dominantes en cadena',
}
PCS_F = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
PCS_S = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
out, perf, seen = [], collections.Counter(), set()
for k, tonic, sc, o in rows:
    if quota[k] <= 0:
        continue
    s = solos[o['melid']]
    if perf[(k, s['perf'])] >= 2:
        continue
    sig = tuple((x[0], x[1]) for x in o['flat']) + tuple(x[1] for x in o['ev'])
    if sig in seen:
        continue
    seen.add(sig)
    perf[(k, s['perf'])] += 1
    quota[k] -= 1
    usar_sost = any('#' in f[2][:2] for f in o['flat'])
    pcs = PCS_S if usar_sost else PCS_F
    ev = o['ev']
    base = ev[0][0] - (ev[0][0] % 8) - 0  # comienzo del primer compás
    base = (ev[0][2]) * 8
    bars = o['b1'] - o['b0'] + 1
    toks, t = [], 0
    for i, (e, p, _) in enumerate(ev):
        pos = e - base
        if pos > t:
            toks.append(f'r:{pos - t}')
            t = pos
        sig_next = (ev[i + 1][0] - base) if i + 1 < len(ev) else bars * 8
        dur = min(max(sig_next - pos, 1), 2)
        toks.append(f'{pcs[p % 12]}{p // 12 - 1}' + (f':{dur}' if dur != 1 else ''))
        t = pos + dur
    if t < bars * 8:
        toks.append(f'r:{bars * 8 - t}')
    chart = '| ' + ' | '.join(' '.join(dict.fromkeys(app_symbol(x[2]) for x in pair)) if pair[0][2] != pair[1][2] else app_symbol(pair[0][2]) for pair in o['chords']) + ' |'
    minor = k in ('iiVm', 'iiVi')
    tempo = int(round(min(max((s['tempo'] or 140) * 0.55, 70), 120) / 5) * 5)
    largo = len(ev)
    avanzada = largo > 13 or any('alt' in f[2] or '9' in f[2] for f in o['flat'])
    out.append(dict(
        id=f'fr-{o["melid"]}-{ev[0][0]}',
        kind=k, name=f'{NOMBRE[k]} · {s["perf"]}', key=pcs[tonic], minor=minor,
        level='Avanzado' if avanzada else 'Intermedio', tempo=tempo, chart=chart, line=' '.join(toks),
        perf=s['perf'], inst=INST.get(s['inst'], s['inst']), melid=o['melid'], bar=o['b0'], notes=largo,
    ))
order = {'iiV': 0, 'iiVI': 1, 'iiVm': 2, 'iiVi': 3, 'dom': 4}
out.sort(key=lambda x: (order[x['kind']], -(x['inst'] in ('trompeta', 'corneta')), x['perf']))
print('// Generado por tools/wjd/frases.py a partir del Weimar Jazz Database 2.1 (ODbL 1.0). No editar a mano.')
print('export const FRASES_CITADAS = ' + json.dumps(out, ensure_ascii=False, indent=1) + ' as const;')

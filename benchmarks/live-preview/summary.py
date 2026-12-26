"""Validate archived browser traces and build the paper exhibits (stdlib only)."""
import csv
import json
import sys
from collections import defaultdict
from pathlib import Path
from statistics import median

root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent


def records(name, count):
    trials = list(map(json.loads, (root / (name + '.jsonl')).read_text().splitlines()))
    assert len(trials) == count, (name, len(trials))
    return trials


def write(name, rows):
    with (root / (name + '.csv')).open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=rows[0], lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


tex = []


def exhibit(key, lines):
    tex.append('\\newcommand{\\' + key + '}{%\n' + '\n'.join(lines) + '%\n}')


def table(key, rows):
    exhibit(key, [' & '.join(map(str, row)) + r' \\' for row in rows])


groups = defaultdict(list)
keys = ('w', 'n', 'filter', 'src', 'dst', 'kind')
for r in records('results', 111) + records('boundary', 66):
    assert r['rgb'] == r['w'] ** 2 * 9 / 16 * 3 * r['n']
    assert r['ms'] >= r['wasm'] > 0 and r['peak'] >= r['base'] > 0
    assert r['samples'] and r['input'] and r['output']
    groups[tuple(r[k] for k in keys)].append(r)

data = {}
for key, rows in groups.items():
    assert sorted(x['rep'] for x in rows) == [1, 2, 3]
    assert len({(x['input'], x['output']) for x in rows}) == 1
    d = dict(zip(keys, key))
    for k in ('input', 'rgb', 'output', 'ms', 'read', 'wasm', 'write', 'gap', 'peak'):
        d[k] = median(x[k] for x in rows)
    d['float_rgb_per_file'] = d['rgb'] * 4 // d['n']
    d['min'] = min(x['ms'] for x in rows)
    d['max'] = max(x['ms'] for x in rows)
    data[key] = d
write('summary', list(data.values()))


def case(w=1280, n=1, f='1', src='jpg', dst='jpg', kind='photo'):
    return data[w, n, f, src, dst, kind]


def span(d):
    return f"{d['min']:.0f}--{d['max']:.0f}"


def ms(d):
    return round(d['ms'])


def scale(w, n, codec='jpg'):
    d = data.get((w, n, '1', codec, codec, 'photo'))
    if not d:
        return '--'
    color = 'rust' if d['ms'] >= 1000 else 'teal'
    return rf"\textcolor{{{color}}}{{{ms(d)}}}"


table('scaleRows', [(n, scale(1280, n), scale(1920, n), scale(3840, n), scale(1920, n, 'png'))
                    for n in [1, 2, 3, 4, 5, 6, 7, 8, 10, 25, 50, 100]])
table('sizeRows', [(label, d['input'], d['rgb'], d['output'], ms(d), span(d))
                   for label, d in [
                       ('JPEG 35', case(1920, src='low')), ('JPEG 92', case(1920)),
                       ('PNG', case(1920, src='png')), ('PPM', case(1920, src='ppm')),
                       *((f'{w} px', case(w, src='matched')) for w in (1280, 1920, 3840))]])
table('contentRows', [(kind.title(), case(1920, src='png', kind=kind)['input'],
                      *(ms(case(1920, src='png', dst=c, kind=kind)) for c in ('jpg', 'png', 'ppm')))
                      for kind in ('flat', 'photo', 'noise')])
table('filterRows', [(label, ms(d), span(d), *[ms(case(n=n, f=f)) if (1280,n,f,'jpg','jpg','photo') in data else '--'
                                              for n in (3, 4, 5, 10)])
                     for f in ('1', '3', '5', '10', '20', 'b3', 'b9')
                     for label in [('Blur ' + f[1:]) if f.startswith('b') else ('Invert $\\times$ ' + f)]
                     for d in [case(f=f)]])
table('costRows', [(name, *(round(d[k], 1) for k in ('read', 'wasm', 'write', 'ms', 'gap')),
                    round(d['peak']/1024)) for name, d in [
                        ('720p', case()), ('1080p', case(1920)), ('4K', case(3840)), ('8K', case(7680)),
                        ('PNG 1080p', case(1920, src='png', dst='png')),
                        ('720p $\\times$ 100', case(n=100))]])

# Fit one proportional coefficient on the remaining configurations, not repetitions.
models = []
for feature in ('n', 'input', 'rgb', 'codec', 'single'):
    errors, fp, fn, total = [], 0, 0, 0
    for key, d in data.items():
        if feature == 'single':
            if d['n'] == 1:
                continue
            predicted = data[(key[0], 1, *key[2:])]['ms'] * d['n']
        else:
            x = 'rgb' if feature == 'codec' else feature
            pool = [s for s in data.values() if s is not d]
            if feature == 'codec':
                def formats(s):
                    return ('jpg' if s['src'] in ('matched', 'low') else s['src'], s['dst'])
                matched = [s for s in pool if formats(s) == formats(d)]
                pool = matched or pool
            predicted = d[x] * median(s['ms'] / s[x] for s in pool)
        errors.append(abs(predicted / d['ms'] - 1) * 100)
        fp += predicted >= 1000 > d['ms']
        fn += predicted < 1000 <= d['ms']
        total += d['ms'] >= 1000
    label = {'n': 'Files', 'input': 'File bytes', 'rgb': 'RGB bytes',
             'codec': 'RGB + codecs', 'single': 'One-file timing'}[feature]
    models.append((label, len(errors), total, f'{median(errors):.1f}', fp, fn))
table('modelRows', models)

sensitivity = []
for budget in (500, 650, 1000, 1500, 2000):
    slow = sum(d['ms'] >= budget for d in data.values())
    mixed = sum(d['min'] < budget <= d['max'] for d in data.values())
    repeated = sum(any(min(a['ms'], b['ms']) >= budget for a, b in zip(rows, rows[1:]))
                   for rows in groups.values())
    sensitivity.append((budget, slow, mixed, repeated))
table('budgetRows', sensitivity)

bursts = defaultdict(list)
for r in records('editor', 24):
    edits, runs, loads = r['edits'], r['runs'], r['loads']
    assert all(abs(e['time']-edits[0]['time']-i*r['interval']) < 75 for i, e in enumerate(edits))
    assert len(edits) == 5 and len(loads) == len(runs)
    assert all(t['n'] == r['n'] and t['start'] < t['end'] for t in runs)
    assert [len(json.loads(e['doc'])['pipeline']) for e in edits] == list(range(1, 6))
    assert loads[-1] >= runs[-1]['start'] >= edits[-1]['time']
    assert runs[-1]['doc'] == edits[-1]['doc']
    assert all(a['end'] <= b['start'] for a, b in zip(runs, runs[1:]))
    stale = 0
    for run in runs:
        idx = next(i for i, e in enumerate(edits) if e['doc'] == run['doc'])
        if idx < 4:
            stale += max(0, run['end'] - edits[idx+1]['time'])
    bursts[r['n'], r['interval']].append(dict(
        rep=r['rep'], runs=len(runs), stale=stale, wait=runs[-1]['start']-edits[-1]['time'],
        load=loads[-1]-edits[-1]['time'], total=sum(t['end']-t['start'] for t in runs)))
ui = []
for (n, interval), rows in sorted(bursts.items()):
    assert sorted(r['rep'] for r in rows) == [1, 2, 3]
    ui.append(dict(n=n, interval=interval, **{k:round(median(r[k] for r in rows))
                   for k in ('runs','stale','wait','load','total')}))
write('editor', ui)
table('editorRows', [r.values() for r in ui])

# Counterfactual scheduling only. Each edit uses the same service time per batch size.
replay = []
for n in (1, 5):
    cost = median((run['end'] - run['start']) for r in records('editor', 24)
                  if r['n'] == n for run in r['runs'])
    for interval in (100, 350, 500, 1000):
        row = [n, interval]
        edits = [i * interval for i in range(5)]
        for delay in (150, 350, 600):
            end = count = 0
            for i, edit in enumerate(edits):
                start = max(edit, end) + delay
                if i == 4 or start < edits[i+1]:
                    end = start + cost
                    count += 1
            row.extend([count, round(end - edits[-1])])
        replay.append(row)
table('replayRows', replay)

bars = []
for y, (label, d) in enumerate([
    ('JPEG 720p', case()), ('JPEG 1080p', case(1920)),
    ('PNG 1080p', case(1920,src='png',dst='png')), ('JPEG 4K', case(3840)),
    ('JPEG 8K', case(7680))]):
    bars.append(rf"\barline{{{label}}}{{{-y}}}{{{ms(d)}}}{{{d['ms']/500:.4f}}}")
exhibit('bars', bars)
(root / 'results.tex').write_text('\n'.join(tex)+'\n')

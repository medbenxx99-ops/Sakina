"""Add/move letter dots in UthmanicWarsh so ف ق ن ي use Hafs-style dots.
usage: python3 -I patch_warsh_dots.py IN.ttf OUT.ttf
- ف: one dot above   - ق: two dots above   - ن: one dot above   - ي: two dots below
The original font has NO dots on isolated/final ف ق ن ي (and puts ف's dot below, Maghrebi style)."""
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.areaPen import AreaPen
from fontTools.pens.boundsPen import BoundsPen

src, dst = sys.argv[1], sys.argv[2]
f = TTFont(src); gs = f.getGlyphSet(); glyf = f['glyf']; gpos = f['GPOS'].table

def contours(name):
    rp = DecomposingRecordingPen(gs); gs[name].draw(rp)
    out, cur = [], []
    for op, a in rp.value:
        cur.append((op, a))
        if op in ('closePath', 'endPath'): out.append(cur); cur = []
    return out
def bbox(c):
    bp = BoundsPen(gs)
    for op, a in c: getattr(bp, op)(*a)
    return bp.bounds
def area(c):
    ap = AreaPen(gs)
    for op, a in c: getattr(ap, op)(*a)
    return abs(ap.value)
def is_dot(c):
    x0, y0, x1, y1 = bbox(c); return 21000 <= area(c) <= 31000 and 180 <= x1 - x0 <= 270 and 180 <= y1 - y0 <= 270
def shift(c, dx, dy):
    return [(op, tuple((round(p[0] + dx), round(p[1] + dy)) if p is not None else None for p in a)) for op, a in c]
def points(cs):
    for c in cs:
        for op, a in c:
            for p in a:
                if p is not None: yield p
def set_glyph(name, cs):
    pen = TTGlyphPen(None)
    for c in cs:
        for op, a in c: getattr(pen, op)(*a)
    glyf[name] = pen.glyph()
def local_top(cs, cx, half=140):
    ys = [p[1] for p in points(cs) if abs(p[0] - cx) <= half]
    return max(ys) if ys else max(p[1] for p in points(cs))
def local_bottom(cs, cx, half=140):
    ys = [p[1] for p in points(cs) if abs(p[0] - cx) <= half]
    return min(ys) if ys else min(p[1] for p in points(cs))

# canonical dot (taken from init qaf) normalised to bottom-left origin
tmpl = [c for c in contours('uniFED7') if is_dot(c)][0]
tb = bbox(tmpl); DOT = shift(tmpl, -tb[0], -tb[1]); DW, DH = tb[2] - tb[0], tb[3] - tb[1]
GAP_X = 45      # space between two side-by-side dots
GAP_Y = 190     # body top -> dot bottom (same as init qaf: 911-714)
def dot_at(cx, bottom): return shift(DOT, cx - DW / 2, bottom)
def two_dots_h(cx, bottom): return [dot_at(cx - (DW + GAP_X) / 2, bottom), dot_at(cx + (DW + GAP_X) / 2, bottom)]

# ---- GPOS helpers (mark-to-base / mark-to-ligature anchors) -------------------------------
def subtables():
    for L in gpos.LookupList.Lookup:
        for st in L.SubTable:
            yield st.ExtSubTable if hasattr(st, 'ExtSubTable') else st
def shift_anchors(name, dy, above=True, comp=None):
    """move this glyph's above (or below) mark anchors by dy so marks clear the new dots."""
    for t in subtables():
        ty = type(t).__name__
        if ty == 'MarkBasePos' and name in t.BaseCoverage.glyphs:
            br = t.BaseArray.BaseRecord[t.BaseCoverage.glyphs.index(name)]
            for a in br.BaseAnchor:
                if a is not None and (a.XCoordinate or a.YCoordinate) and ((a.YCoordinate > 300) == above):
                    a.YCoordinate += int(round(dy))
        elif ty == 'MarkLigPos' and name in t.LigatureCoverage.glyphs:
            la = t.LigatureArray.LigatureAttach[t.LigatureCoverage.glyphs.index(name)]
            for ci, cr in enumerate(la.ComponentRecord):
                if comp is not None and ci != comp: continue
                for a in cr.LigatureAnchor:
                    if a is not None and (a.XCoordinate or a.YCoordinate) and ((a.YCoordinate > 300) == above):
                        a.YCoordinate += int(round(dy))

log = []
def counter_center(cs, rightmost=True):
    # eye of ف/ق: smallest closed contour that is not a dot
    cand = [c for c in cs if not is_dot(c)]
    cand.sort(key=area); c = cand[0]; b = bbox(c)
    return (b[0] + b[2]) / 2, b

# ---- 1) ف/ق that already carry a dot (initial/medial forms, ligatures) ---------------------
pairs = {  # feh glyph -> qaf glyph with identical shape
 'uniFED3': 'uniFED7', 'uniFED4': 'uniFED8', 'uniFED3.calt': 'uniFED7.calt', 'uniFED3.zz08': 'uniFED7.zz08',
 'uniFED3.zz25': 'uniFED7.zz25', 'uniFED4.calt': 'uniFED8.calt', 'uniFED4.zz07': 'uniFED8.zz07',
 'uniFED3_uniFEF0': 'uniFED7_uniFEF0', 'uniFED3_uniFEF2': 'uniFED7_uniFEF2', 'uniFED4_uniFEF0': 'uniFED8_uniFEF0',
 'uniFED4_uniFBAF': 'uniFED8_uniFBAF'}
for feh, qaf in pairs.items():
    fc, qc = contours(feh), contours(qaf)
    fdots = [c for c in fc if is_dot(c)]; qdots = [c for c in qc if is_dot(c)]
    # the dot that is BELOW (y < 100 at its top) is ف's; the one above in the ligature (if any) belongs to another letter
    below = [c for c in fdots if bbox(c)[3] < 400]
    above_q = [c for c in qdots if bbox(c)[1] > 700]
    if not (len(below) != 1 or len(above_q) != 1):
        qb = bbox(above_q[0]); newdot = shift(DOT, qb[0] - 0, qb[1] - 0)
        new = [c for c in fc if c is not below[0]] + [newdot]
        set_glyph(feh, new)
    else:
        log.append(f'pair {feh}/{qaf}: outline inherited (composite), anchors copied')
    # marks: use the qaf counterpart's anchors (it already has a dot above)
    for t in subtables():
        ty = type(t).__name__
        if ty == 'MarkBasePos' and feh in t.BaseCoverage.glyphs and qaf in t.BaseCoverage.glyphs:
            t.BaseArray.BaseRecord[t.BaseCoverage.glyphs.index(feh)] = t.BaseArray.BaseRecord[t.BaseCoverage.glyphs.index(qaf)]
        elif ty == 'MarkLigPos' and feh in t.LigatureCoverage.glyphs and qaf in t.LigatureCoverage.glyphs:
            t.LigatureArray.LigatureAttach[t.LigatureCoverage.glyphs.index(feh)] = t.LigatureArray.LigatureAttach[t.LigatureCoverage.glyphs.index(qaf)]
    log.append(f'feh dot moved above: {feh}')
# qaf (init/medial/ligatures): one dot -> two dots side by side
for qaf in list(pairs.values()):
    qc = contours(qaf)
    ds = [c for c in qc if is_dot(c) and bbox(c)[1] > 700]
    if len(ds) != 1: log.append(f'qaf {qaf}: outline inherited'); continue
    b = bbox(ds[0]); cx = (b[0] + b[2]) / 2
    new = [c for c in qc if c is not ds[0]] + two_dots_h(cx, b[1])
    set_glyph(qaf, new); log.append(f'qaf 2 dots: {qaf}')

# ---- 2) isolated / final forms (no dots in the font) -------------------------------------
def add_above(name, n, comp_center=None, anchor_comp=None):
    cs = contours(name)
    if comp_center is None: cx, _ = counter_center(cs)
    else: cx = comp_center
    top = local_top(cs, cx); bottom = top + GAP_Y - 40
    dots = [dot_at(cx, bottom)] if n == 1 else two_dots_h(cx, bottom)
    set_glyph(name, cs + dots)
    shift_anchors(name, (bottom + DH + 50) - 0 - min(1100, 850) if False else (bottom + DH) - top + 30, above=True, comp=anchor_comp)
    log.append(f'+{n} dot above: {name} cx={cx:.0f} top={top:.0f}')
def add_below2(name, cx, anchor_comp=None):
    cs = contours(name)
    bot = local_bottom(cs, cx, 160); top_dot = bot - 40
    dots = two_dots_h(cx, top_dot - DH)
    set_glyph(name, cs + dots)
    shift_anchors(name, -(DH + 40), above=False, comp=anchor_comp)
    log.append(f'+2 dots below: {name} cx={cx:.0f} bot={bot:.0f}')

for n, k in (('feh', 1), ('uniFED2', 1), ('qaf', 2), ('uniFED6', 2)): add_above(n, k)
for n in ('noon', 'uniFEE6'):
    cs = contours(n); b = bbox([seg for c in cs for seg in c]) if False else None
    xs = [p[0] for p in points(cs)]; cx = (min(xs) + max(xs)) / 2
    add_above(n, 1, comp_center=cx)
for n in ('yeh', 'uniFEF2'):
    cs = contours(n); xs = [p[0] for p in points(cs)]; cx = (min(xs) + max(xs)) / 2
    add_below2(n, cx)


def lig_targets():
    g = f['GSUB'].table; out = {}
    for L in g.LookupList.Lookup:
        for st in L.SubTable:
            t = st.ExtSubTable if hasattr(st, 'ExtSubTable') else st
            if type(t).__name__ != 'LigatureSubst': continue
            for first, ligs in t.ligatures.items():
                for l in ligs:
                    comps = [first] + list(l.Component)
                    if len(comps) <= 3 and comps[-1] in ('uniFEF2', 'uniFEE6'): out[l.LigGlyph] = comps
    return out
def rel_center(name):
    xs = [p[0] for p in points(contours(name))]; return (min(xs) + max(xs)) / 2 - min(xs)
REL = {'uniFEF2': rel_center('uniFEF2'), 'uniFEE6': rel_center('uniFEE6')}
done_bodies = set()
def body_of(lig):
    best = None; ba = -1
    for c in glyf[lig].components:
        cs = contours(c.glyphName)
        a = max((area(x) for x in cs), default=0)
        if a > ba: ba, best = a, c.glyphName
    return best
targets = lig_targets()
bases = {}   # shared body glyph -> (kind, [users])
for lig, comps in targets.items():
    if glyf[lig].isComposite():
        b = body_of(lig)
        bases.setdefault(b, (comps[-1], []))[1].append(lig)
# every user of a shared body must be a target of the same kind, otherwise the dots would leak into other ligatures
for g_name in glyf.keys():
    if glyf[g_name].isComposite():
        for c in glyf[g_name].components:
            if c.glyphName in bases and g_name not in targets:
                log.append(f'WARNING: shared body {c.glyphName} also used by non-target {g_name}')
for lig, comps in sorted(targets.items()):
    last = comps[-1]; ci = len(comps) - 1
    if glyf[lig].isComposite():
        body = body_of(lig)
        if body in done_bodies: pass
        else:
            done_bodies.add(body); cs = contours(body)
            xs = [p[0] for p in points(cs)]; cx = min(xs) + REL[last]
            if last == 'uniFEF2':
                bot = local_bottom(cs, cx, 160); set_glyph(body, cs + two_dots_h(cx, bot - 40 - DH)); log.append(f'+2 dots below (shared body {body})')
            else:
                top = local_top(cs, cx); set_glyph(body, cs + [dot_at(cx, top + GAP_Y - 40)]); log.append(f'+1 dot above (shared body {body})')
        cs = contours(lig); xs = [p[0] for p in points(cs)]; cx = min(xs) + REL[last]
    elif lig not in done_bodies:
        done_bodies.add(lig)
        cs = contours(lig); xs = [p[0] for p in points(cs)]; cx = min(xs) + REL[last]
        if last == 'uniFEF2':
            bot = local_bottom(cs, cx, 160); set_glyph(lig, cs + two_dots_h(cx, bot - 40 - DH)); log.append(f'+2 dots below (lig): {lig}')
        else:
            top = local_top(cs, cx); set_glyph(lig, cs + [dot_at(cx, top + GAP_Y - 40)]); log.append(f'+1 dot above (lig): {lig}')
    if last == 'uniFEF2': shift_anchors(lig, -(DH + 40), above=False, comp=ci)
    else:
        cs = contours(lig); xs = [p[0] for p in points(cs)]; cx = min(xs) + REL[last]
        top = local_top([c for c in cs if not is_dot(c)] or cs, cx)
        shift_anchors(lig, GAP_Y - 40 + DH - 0 + 30, above=True, comp=ci)
f.save(dst)
print('\n'.join(log))

# Figure 4.1 architecture, textbook Figure 26-4 style: pale yellow boxes, black borders,
# plain black one-way arrows in pairs, short data label beside each arrow.
import math, os, sys
W, H = 2000, 1260
FILL = '#F3F5C6'
o = []
def esc(s): return s.replace('&', '&amp;').replace('<', '&lt;')
def text(x, y, s, size=30, anchor='middle', bold=False):
    lines = s.split('\n'); lh = size * 1.25
    y0 = y - (len(lines) - 1) * lh / 2 + size * 0.35
    for i, l in enumerate(lines):
        o.append(f'<text x="{x:.1f}" y="{y0+i*lh:.1f}" font-size="{size}" text-anchor="{anchor}"'
                 f'{" font-weight=\"700\"" if bold else ""}>{esc(l)}</text>')
B = {}
def box(k, cx, cy, w, h, label):
    B[k] = (cx - w/2, cy - h/2, cx + w/2, cy + h/2)
    o.append(f'<rect x="{cx-w/2}" y="{cy-h/2}" width="{w}" height="{h}" fill="{FILL}" stroke="#000" stroke-width="3"/>')
    text(cx, cy, label, 34)
def arrow(pts):
    d = 'M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y in pts)
    o.append(f'<path d="{d}" fill="none" stroke="#000" stroke-width="3" marker-end="url(#ah)"/>')
def pair(p1, p2, lab_f, lab_b, gap=18, dist=16, t=0.5, tb=None):
    """p1->p2 drawn on one side, p2->p1 on the other side; labels outside each arrow."""
    (x1, y1), (x2, y2) = p1, p2
    L = math.hypot(x2-x1, y2-y1); ux, uy = (x2-x1)/L, (y2-y1)/L; nx, ny = -uy, ux
    a = [(x1+nx*gap, y1+ny*gap), (x2+nx*gap, y2+ny*gap)]
    b = [(x2-nx*gap, y2-ny*gap), (x1-nx*gap, y1-ny*gap)]
    arrow(a); arrow(b)
    for lab, s, tt in ((lab_f, 1, t), (lab_b, -1, tb if tb is not None else t)):
        mx, my = x1+(x2-x1)*tt, y1+(y2-y1)*tt
        off = gap + dist
        lx, ly = mx + nx*off*s, my + ny*off*s
        n_l = lab.count('\n') + 1
        if abs(ux) > abs(uy):          # mostly horizontal: label above/below
            ly += (ny*s) * (n_l*30*1.25/2)
            anchor = 'middle'
        else:                           # mostly vertical: label left/right
            anchor = 'start' if nx*s > 0 else 'end'
        text(lx, ly, lab, 28, anchor)

# boxes
box('BR', 250, 160, 320, 130, 'เว็บเบราว์เซอร์')
box('LA', 250, 820, 320, 130, 'แอป LINE')
box('UI', 1000, 190, 360, 200, 'ส่วนติดต่อผู้ใช้')
box('PR', 1000, 620, 360, 200, 'ส่วนประมวลผล')
box('DB', 1000, 1010, 360, 140, 'ส่วนจัดเก็บข้อมูล')
box('TU', 1750, 420, 320, 130, 'TU REST API')
box('LM', 1750, 820, 320, 130, 'LINE Messaging API')

# system boundary (dashed, no fill) and group titles
o.insert(0, '<rect x="770" y="60" width="460" height="1030" fill="none" stroke="#000" stroke-width="2" stroke-dasharray="14 10"/>')
text(1000, 34, 'ระบบจัดการและติดตามครุภัณฑ์', 32, bold=True)
text(250, 40, 'ผู้ใช้งาน', 32, bold=True)
text(1750, 300, 'ระบบภายนอก', 32, bold=True)

# browser <-> UI
pair((820, 160), (410, 160), 'หน้าเว็บ', 'คำขอและข้อมูลที่กรอก', t=0.5, tb=0.5)
# UI <-> processing
pair((1000, 290), (1000, 520), 'คำสั่งและ\nข้อมูลรายการ', 'ผลการ\nทำรายการ')
# processing <-> storage
pair((1000, 720), (1000, 940), 'บันทึกรายการ\nและประวัติ', 'ข้อมูลครุภัณฑ์\nและผู้ใช้')
# processing <-> TU REST API (diagonal)
pair((1180, 560), (1590, 440), 'ข้อมูลบัญชี', 'ผลยืนยันตัวตน', gap=16, dist=34, t=0.55, tb=0.38)
# processing <-> LINE Messaging API
pair((1180, 690), (1590, 810), 'ข้อความแจ้งเตือน', 'เหตุการณ์จาก LINE', gap=16, dist=34, t=0.42, tb=0.62)
# LINE Messaging API -> LINE app (route below)
arrow([(1750, 885), (1750, 1180), (250, 1180), (250, 885)])
text(1000, 1150, 'ข้อความแจ้งเตือนและริชเมนู', 28)
# LINE app -> UI (link opens web page)
arrow([(410, 820), (600, 820), (600, 262), (820, 262)])
text(580, 535, 'ลิงก์เปิด\nหน้าเว็บ', 28, 'end')

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">'
       '<defs><marker id="ah" markerWidth="20" markerHeight="16" refX="19" refY="8" orient="auto" markerUnits="userSpaceOnUse">'
       '<path d="M0,0 L20,8 L0,16 z" fill="#000"/></marker></defs>'
       '<style>text{font-family:"Sarabun","TH SarabunPSK",sans-serif;fill:#000}</style>'
       f'<rect width="{W}" height="{H}" fill="#fff"/>' + ''.join(o) + '</svg>')
out = sys.argv[1] if len(sys.argv) > 1 else '.'
open(os.path.join(out, 'Architecture_textbook.svg'), 'w').write(svg)

here = os.path.abspath(os.path.dirname(__file__))
html = ('<html><head><style>@font-face{font-family:Sarabun;src:url(file://%s/Sarabun-Regular.ttf)}'
        '@font-face{font-family:Sarabun;font-weight:700;src:url(file://%s/Sarabun-Bold.ttf)}'
        'body{margin:0}</style></head><body>%s</body></html>') % (here, here, svg)
open(os.path.join(here, '_r.html'), 'w').write(html)
# render: node render.js (playwright, scale 1.6)

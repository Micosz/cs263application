import json, sys
OX=70  # x offset
EW,EH=230,80; DW,DH=160,84
ENT={ # name: (x,y,w,label)
 'TR':(560,90,230,'คำขอส่งต่อ'),
 'R':(1120,90,200,'ห้อง'),
 'U':(560,560,230,'ผู้ใช้'),
 'A':(1080,560,230,'ครุภัณฑ์'),
 'T':(1630,560,200,'ประเภท\nครุภัณฑ์'),
 'L':(160,380,180,'บัญชี LINE\nที่เชื่อม'),
 'N':(160,760,180,'การตั้งค่า\nแจ้งเตือน'),
 'CH':(830,880,230,'ประวัติการ\nเปลี่ยนแปลง'),
 'RI':(1560,880,230,'รายการใน\nรอบทบทวน'),
 'RR':(1640,1200,200,'รอบทบทวน'),
 'RS':(1060,1200,200,'ผลการทบทวน'),
}
def box(k):
  x,y,w,_=ENT[k]; return x-w/2,y-EH/2,x+w/2,y+EH/2
# relationships: label, diamond center, path1 (from entity1 to diamond), card1, path2 (diamond to entity2), card2
REL=[
 ('ห้องปลายทาง',(840,90),[('TR','r'),'D'],'m',['D',('R','l')],'1'),
 ('รับผิดชอบ',(820,560),[('U','r'),'D'],'1',['D',('A','l')],'m'),
 ('จัดอยู่ใน',(1400,560),[('A','r'),'D'],'m',['D',('T','l')],'1'),
 ('เชื่อม',(385,380),[('L','r'),'D'],'1',['D',(385,540),('U','l',540)],'1'),
 ('กำหนด',(385,760),[('N','r'),'D'],'1',['D',(385,580),('U','l',580)],'1'),
 ('ทำรายการ',(475,300),[('TR','b',475),'D'],'m',['D',('U','t',475)],'1'),
 ('เป็นผู้รับ',(600,400),[('TR','b',600),'D'],'m',['D',('U','t',600)],'1'),
 ('ถูกขอส่งต่อ',(820,280),[('TR','b',650),(650,280),'D'],'m',['D',(995,280),('A','t',995)],'1'),
 ('ตั้งอยู่ใน',(1120,300),[('R','b'),'D'],'1',['D',('A','t',1120)],'m'),
 ('ดำเนินการ',(620,740),[('U','b',620),'D'],'1',['D',(620,880),('CH','l')],'m'),
 ('มีประวัติ',(1040,740),[('A','b',1040),'D'],'1',['D',(1040,880),('CH','r')],'m'),
 ('อยู่ในรอบ',(1305,880),[('A','b',1150),(1150,880),'D'],'1',['D',('RI','l')],'m'),
 ('ครอบคลุม',(1640,1040),[('RR','t'),'D'],'1',['D',('RI','b',1640)],'m'),
 ('มีผล',(1300,1200),[('RI','b',1480),(1480,1200),'D'],'1',['D',('RS','r')],'1'),
 ('บันทึกผล',(740,1200),[('U','b',490),(490,1200),'D'],'1',['D',('RS','l')],'m'),
 ('ห้องที่ตรวจพบ',(1400,1320),[('R','r'),(1800,90),(1800,1320),'D'],'1',['D',(1060,1320),('RS','b')],'m'),
 ('อ้างอิงคำขอ',(260,1290),[('TR','l'),(30,90),(30,1290),'D'],'1',['D',(900,1290),('CH','b',900)],'m'),
]
def pt(p,dc):
  if p=='D': return None
  if isinstance(p,tuple) and isinstance(p[0],str):
    k,side=p[0],p[1]; x,y,w,_=ENT[k]; x0,y0,x1,y1=box(k)
    v=p[2] if len(p)>2 else (x if side in 'tb' else y)
    return {'t':(v,y0),'b':(v,y1),'l':(x0,v),'r':(x1,v)}[side]
  return p
def dvert(dc,toward):
  x,y=dc; DW,DH=DS[dc]; tx,ty=toward
  if abs(tx-x)>abs(ty-y): return (x+DW/2*(1 if tx>x else -1),y)
  return (x,y+DH/2*(1 if ty>y else -1))
from PIL import ImageFont
F=ImageFont.truetype('Sarabun-Regular.ttf',26)
DS={dc:(max(160,F.getlength(l)+80),max(84,(max(160,F.getlength(l)+80))*0.46)) for l,dc,*_ in REL}
lines=[];labels=[];diam=[]
FONT="Sarabun"
def card(p_ent,p_next,txt):
  # label near entity end, offset perpendicular
  (x0,y0),(x1,y1)=p_ent,p_next
  if x0==x1: # vertical
    d=1 if y1>y0 else -1; return (x0+13,y0+d*24,txt,'start')
  d=1 if x1>x0 else -1; return (x0+d*20,y0-10,txt,'middle')
cross=[]
for lab,dc,p1,c1,p2,c2 in REL:
  diam.append((lab,dc))
  for path,c,first in ((p1,c1,True),(p2,c2,False)):
    pts=[]
    for i,p in enumerate(path):
      if p=='D':
        nb=path[i+1] if i==0 else path[i-1]
        nb=pt(nb,dc)
        pts.append(dvert(dc,nb))
      else: pts.append(pt(p,dc))
    lines.append(pts)
    if first: labels.append(card(pts[0],pts[1],c))
    else: labels.append(card(pts[-1],pts[-2],c))
W,H=1960,1420
o=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
'<style>text{font-family:"Sarabun","TH SarabunPSK",sans-serif;fill:#1e1e1a}</style>',
f'<rect width="{W}" height="{H}" fill="#ffffff"/>',f'<g transform="translate({OX},20)">']
# hop at crossing (x=900,y=1200): draw line with hop
for pts in lines:
  d='M'+' L'.join(f'{x:.1f},{y:.1f}' for x,y in pts)
  o.append(f'<path d="{d}" fill="none" stroke="#2b2b25" stroke-width="2.6"/>')
# hop: white gap + arc on horizontal y=1200 crossing at x=900
o.append('<path d="M888,1200 L912,1200" stroke="#fff" stroke-width="6"/>')
o.append('<path d="M886,1200 A14,14 0 0 1 914,1200" fill="none" stroke="#2b2b25" stroke-width="2.6"/>')
for lab,(x,y) in diam:
  DW,DH=DS[(x,y)]
  o.append(f'<polygon points="{x},{y-DH/2} {x+DW/2},{y} {x},{y+DH/2} {x-DW/2},{y}" fill="#f5f6c5" stroke="#2b2b25" stroke-width="2.6"/>')
  o.append(f'<text x="{x}" y="{y+9}" font-size="26" text-anchor="middle">{lab}</text>')
for k,(x,y,w,lab) in ENT.items():
  x0,y0,x1,y1=box(k)
  o.append(f'<rect x="{x0}" y="{y0}" width="{w}" height="{EH}" fill="#dcddb0" stroke="#2b2b25" stroke-width="3"/>')
  ls=lab.split('\n')
  for i,l in enumerate(ls):
    yy=y+9+(i-(len(ls)-1)/2)*31
    o.append(f'<text x="{x}" y="{yy}" font-size="28" text-anchor="middle">{l}</text>')
for x,y,t,a in labels:
  o.append(f'<text x="{x}" y="{y+8}" font-size="26" text-anchor="{a}">{t}</text>')
o.append('</g></svg>')
open(sys.argv[1],'w').write('\n'.join(o))

# Génère media/seq04/fiche-releve-A3.pdf (fiche de relevé A3 paysage) — python3 outils/fiche_releve.py
from reportlab.lib.pagesizes import A3, landscape
from reportlab.pdfgen import canvas
from reportlab.lib.units import mm
from reportlab.lib.colors import HexColor, white
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
pdfmetrics.registerFont(TTFont('DV', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('DVB', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'))
W, H = landscape(A3)
NAV = HexColor('#0f2c6e'); OR = HexColor('#f2600f'); GR = HexColor('#cfd9e8'); GL = HexColor('#e7eef8'); INK = HexColor('#13223f'); Y = HexColor('#ffc52e')
c = canvas.Canvas('media/seq04/fiche-releve-A3.pdf', pagesize=(W, H)); c.setTitle("Fiche de relevé A3 — Seconde EMNB")
m = 12*mm
c.setFillColor(NAV); c.rect(m, H-m-16*mm, W-2*m, 16*mm, fill=1, stroke=0)
c.setFillColor(white); c.setFont('DVB', 20); c.drawString(m+6*mm, H-m-11*mm, "FICHE DE RELEVÉ")
c.setFont('DV', 11); c.drawString(m+78*mm, H-m-10.5*mm, "Seconde EMNB · Lycée des métiers Urbain Vitry · Séquence 04 — Le relevé architectural")
c.setFillColor(Y); c.rect(m, H-m-19*mm, W-2*m, 3*mm, fill=1, stroke=0)
top = H-m-23*mm; colR = 112*mm; xR = W-m-colR; zoneW = xR-m-6*mm; bot = m+8*mm
c.setStrokeColor(GL); c.setLineWidth(0.4)
x = m
while x <= m+zoneW+0.1: c.line(x, bot, x, top); x += 5*mm
y = bot
while y <= top+0.1: c.line(m, y, m+zoneW, y); y += 5*mm
c.setStrokeColor(INK); c.setLineWidth(1.2); c.rect(m, bot, zoneW, top-bot)
c.setFillColor(NAV); c.setFont('DVB', 11); c.drawString(m+3*mm, top-6*mm, "CROQUIS À MAIN LEVÉE (au crayon) — cotes en mètres, 2 décimales")
cx, cy = m+zoneW-14*mm, top-17*mm
c.setStrokeColor(INK); c.setFillColor(white); c.circle(cx, cy, 9*mm, fill=1)
p = c.beginPath(); p.moveTo(cx, cy+8*mm); p.lineTo(cx-3*mm, cy-4*mm); p.lineTo(cx, cy-1.5*mm); p.lineTo(cx+3*mm, cy-4*mm); p.close(); c.setFillColor(OR); c.drawPath(p, fill=1, stroke=1)
c.setFillColor(INK); c.setFont('DVB', 10); c.drawCentredString(cx, cy+10*mm, "N")
c.setFont('DV', 7.5); c.drawCentredString(cx, cy-13*mm, "orientez la flèche")
def box(y0, h, title):
    c.setStrokeColor(INK); c.setLineWidth(1.2); c.rect(xR, y0-h, colR, h)
    c.setFillColor(NAV); c.rect(xR, y0-7*mm, colR, 7*mm, fill=1, stroke=0); c.setFillColor(white); c.setFont('DVB', 10); c.drawString(xR+3*mm, y0-5*mm, title)
y0 = top
box(y0, 52*mm, "CARTOUCHE")
c.setFillColor(INK); c.setFont('DV', 10)
for i, lab in enumerate(["Élève 1 :", "Élève 2 :", "Date :", "Pièce / ouvrage relevé :", "Mesureur / noteur :"]):
    yy = y0-15*mm-i*8*mm; c.drawString(xR+3*mm, yy, lab); c.setStrokeColor(GR); c.setLineWidth(0.6); c.line(xR+46*mm, yy-1*mm, xR+colR-3*mm, yy-1*mm)
y0 -= 58*mm
th = y0-(bot+62*mm)
box(y0, th, "TABLEAU DES MESURES")
c.setFont('DVB', 9); c.setFillColor(INK)
cols = [xR, xR+55*mm, xR+82*mm, xR+colR]
c.drawString(cols[0]+2*mm, y0-12*mm, "Élément"); c.drawString(cols[1]+2*mm, y0-12*mm, "Mesure (m)"); c.drawString(cols[2]+2*mm, y0-12*mm, "Outil")
c.setStrokeColor(GR); c.setLineWidth(0.6)
yy = y0-14*mm
while yy > y0-th+2*mm: c.line(xR, yy, xR+colR, yy); yy -= 8*mm
for xx in cols[1:3]: c.line(xx, y0-7*mm, xx, y0-th)
y0 = bot+58*mm
box(y0, 58*mm, "CONTRÔLES")
c.setFillColor(INK); c.setFont('DV', 9.3)
L = ["1. Somme des cotes partielles = cote totale ?   ☐ oui   ☐ non",
     "    ........ + ........ + ........ + ........ + ........ = ........",
     "2. Diagonale : √(L² + l²) = ........   mesurée : ........   ☐ ok",
     "3. Double mesure : élève 1 ........   élève 2 ........   ☐ ok",
     "4. Escalier : nb × h = ........   H mesurée : ........   ☐ ok"]
for i, s in enumerate(L): c.drawString(xR+3*mm, y0-15*mm-i*8.5*mm, s)
c.setFont('DV', 8); c.setFillColor(HexColor('#55637e'))
c.drawString(m, m+2*mm, "Croquis d'abord, mesures ensuite · Le mesureur annonce, le noteur répète · Télémètre : jamais vers les yeux · En découverte : on attend un relevé lisible et cohérent, pas parfait.")
c.save()

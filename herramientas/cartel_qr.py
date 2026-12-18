"""Cartel A4 con QR de la web de peticiones. Uso: python3 herramientas/cartel_qr.py SALIDA.pdf"""
import sys, os
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.graphics import renderPDF
from reportlab.lib.colors import HexColor

URL = "https://meldroide99.github.io/Deporte-semanal/"
RAIZ = os.path.join(os.path.dirname(__file__), "..")
import tempfile
from PIL import Image
TMP = tempfile.mkdtemp()
ORIG = "/mnt/project-files/deporte/banderas"  # originales en alta resolución, si existen
for k in ["A", "B", "C", "D", "E", "CSS"]:
    cand = [os.path.join(ORIG, f) for f in (os.listdir(ORIG) if os.path.isdir(ORIG) else []) if f.startswith(k + "_") and not f.endswith(".pdf")]
    im = Image.open(cand[0] if cand else os.path.join(RAIZ, "img/banderas", k + ".webp")).convert("RGB")
    w, h = im.size
    if w / h > 1.5: nw = int(h * 1.5); im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else: nh = int(w / 1.5); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    im.save(os.path.join(TMP, k + ".png"))
OSCURO, GT, CAB, ART, SUAVE = HexColor("#1F2A36"), HexColor("#2F5D8C"), HexColor("#3C8D5A"), HexColor("#C8702A"), HexColor("#F4F6F8")

W, H = A4
c = canvas.Canvas(sys.argv[1], pagesize=A4)
c.setTitle("Deporte semanal · Peticiones")
c.setFillColor(OSCURO); c.rect(0, H - 150, W, 150, stroke=0, fill=1)
c.setFillColor(HexColor("#FFFFFF")); c.setFont("Helvetica-Bold", 40); c.drawCentredString(W / 2, H - 85, "DEPORTE SEMANAL")
c.setFont("Helvetica", 16); c.drawCentredString(W / 2, H - 118, "Peticiones de ventanas · G · C · N")

# QR
lado = 300
qr = QrCodeWidget(URL); qr.barLevel = "M"
b = qr.getBounds(); d = Drawing(lado, lado, transform=[lado / (b[2] - b[0]), 0, 0, lado / (b[3] - b[1]), 0, 0]); d.add(qr)
x, y = (W - lado) / 2, H - 150 - 50 - lado
c.setFillColor(SUAVE); c.roundRect(x - 20, y - 20, lado + 40, lado + 40, 18, stroke=0, fill=1)
renderPDF.draw(d, c, x, y)
c.setFillColor(OSCURO); c.setFont("Helvetica", 11); c.drawCentredString(W / 2, y - 45, URL)

# Banderas
cias = ["A", "B", "C", "D", "E", "CSS"]
bw, bh, gap = 66, 44, 14
total = len(cias) * bw + (len(cias) - 1) * gap
x0, yb = (W - total) / 2, y - 140
for i, k in enumerate(cias):
    xi = x0 + i * (bw + gap)
    c.drawImage(os.path.join(TMP, k + ".png"), xi, yb, bw, bh, mask="auto")
    c.setStrokeColor(HexColor("#D0D7DF")); c.rect(xi, yb, bw, bh, stroke=1, fill=0)
    c.setFillColor(OSCURO); c.setFont("Helvetica-Bold", 12); c.drawCentredString(xi + bw / 2, yb - 16, k)
# CAB y ART, con su escudo
for i, (t, col) in enumerate([("CAB", CAB), ("ART", ART)]):
    xi = W / 2 - 110 + i * 120
    esc = os.path.join(ORIG, t + "_escudo_transparente.png")
    if not os.path.exists(esc): esc = os.path.join(RAIZ, "img/banderas", t + ".webp")
    im = Image.open(esc).convert("RGBA"); ruta = os.path.join(TMP, t + "_e.png"); im.save(ruta)
    alto = 46; ancho = alto * im.size[0] / im.size[1]
    c.drawImage(ruta, xi, yb - 84, ancho, alto, mask="auto")
    c.setFillColor(col); c.setFont("Helvetica-Bold", 15); c.drawString(xi + ancho + 8, yb - 66, t)

# Pasos
c.setFillColor(GT); c.setFont("Helvetica-Bold", 15)
c.drawCentredString(W / 2, 70, "Escanea  ·  Elige tu unidad  ·  Marca tus ventanas  ·  Envía")
c.setFillColor(HexColor("#888888")); c.setFont("Helvetica", 10)
c.drawCentredString(W / 2, 48, "Puedes modificar tu petición hasta el cierre del plazo.")
c.showPage(); c.save()
print("guardado", sys.argv[1])

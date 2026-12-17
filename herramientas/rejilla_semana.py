"""Rejilla semanal (Excel + PDF) con el estilo del modelo base y banderas.
Uso: python3 herramientas/rejilla_semana.py ASIGNACION.json SEMANA CARPETA_SALIDA
ASIGNACION.json: {"L-MAN": "B", "L-FIN": "CAB", "X-MAN": "EMPATE", "J-MAN": "", ...} (como lo da la web)."""
import json, os, sys, tempfile
from PIL import Image
from openpyxl import Workbook
from openpyxl.drawing.image import Image as XImg
from openpyxl.drawing.spreadsheet_drawing import OneCellAnchor, AnchorMarker
from openpyxl.drawing.xdr import XDRPositiveSize2D
from openpyxl.utils.units import pixels_to_EMU
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DIAS = ["L", "M", "X", "J", "V", "S"]
DIAS_LARGO = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
INST = ["G", "C", "N"]
INST_LARGO = {"G": "Gimnasio", "C": "Carpa (cardio y tatami)", "N": "Granero (fuerza)"}
VENT = [("MAN", "Mañana", "07:30–09:30"), ("FIN", "Final de mañana", "10:30–12:00"), ("TAR", "Tarde", "15:30–17:00")]
FIJAS = {**{("FIN", d): {i: "CAB"} for d, i in [("L", "G"), ("J", "G"), ("M", "C"), ("V", "C"), ("X", "N"), ("S", "N")]},
         **{("TAR", d): {i: "ART"} for d, i in [("L", "G"), ("J", "G"), ("M", "C"), ("V", "C"), ("X", "N")]}}
COL = {"GT": "2F5D8C", "CAB": "3C8D5A", "ART": "C8702A", "LOTE": "E3EDF7", "LIBRE": "E6E6E6", "EMPATE": "F2C744", "OSCURO": "1F2A36", "SUAVE": "F4F6F8"}
CIAS = ["A", "B", "C", "D", "E", "CSS"]


def celdas(asig):
    """Devuelve {(fila 0-8, col 0-6): (texto, color, tinta, bandera, alto)}; alto = filas fusionadas."""
    out = {}
    for w, (v, _, _) in enumerate(VENT):
        top = w * 3
        for k, d in enumerate(DIAS):
            if v == "TAR" and d == "S":
                out[(top, k)] = ("Uso libre", "LIBRE", "888888", None, 3); continue
            r = asig.get(f"{d}-{v}", "")
            if r == "": txt, col, tin, ban = ("Uso libre" if v == "MAN" else ""), ("LIBRE" if v == "MAN" else "LOTE"), "888888", None
            elif r == "EMPATE": txt, col, tin, ban = "Empate", "EMPATE", COL["OSCURO"], None
            elif r in ("CAB", "ART"): txt, col, tin, ban = r, r, "FFFFFF", None
            else: txt, col, tin, ban = r, "GT", "FFFFFF", r
            if v == "MAN":
                out[(top, k)] = (txt, col, tin, ban, 3); continue
            fijas = FIJAS.get((v, d), {})
            for i, ins in enumerate(INST):
                out[(top + i, k)] = (ins_u := fijas[ins], ins_u, "FFFFFF", None, 1) if ins in fijas else (txt, col, tin, ban, 1)
    for f in range(9):
        out[(f, 6)] = ("Uso libre" if f == 0 else "", "LIBRE", "888888", None, 9 if f == 0 else 0)
    return out


def banderas():
    tmp = tempfile.mkdtemp(); res = {}
    orig = "/mnt/project-files/deporte/banderas"
    for k in CIAS:
        cand = [os.path.join(orig, f) for f in (os.listdir(orig) if os.path.isdir(orig) else []) if f.startswith(k + "_") and not f.endswith(".pdf")]
        im = Image.open(cand[0] if cand else os.path.join(RAIZ, "img/banderas", k + ".webp")).convert("RGB")
        w, h = im.size
        if w / h > 1.5: nw = int(h * 1.5); im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
        else: nh = int(w / 1.5); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
        res[k] = os.path.join(tmp, k + ".png"); im.resize((300, 200), Image.LANCZOS).save(res[k])
    return res


def excel(asig, semana, ruta, ban):
    F = "Arial"; ctr = Alignment(horizontal="center", vertical="center", wrap_text=True)
    wb = Workbook(); ws = wb.active; ws.title = "Semana " + semana; ws.sheet_view.showGridLines = False
    ws["A1"] = f"DEPORTE SEMANAL · SEMANA {semana}"; ws["A1"].font = Font(name=F, size=18, bold=True, color=COL["OSCURO"])
    ws["A2"] = "Asignación de G · C · N   |   Fijas de CAB y ART   |   Lo que no está asignado es de uso libre"; ws["A2"].font = Font(name=F, size=10, color="666666")
    ws.column_dimensions["A"].width = 17; ws.column_dimensions["B"].width = 24
    for k in range(7): ws.column_dimensions[chr(67 + k)].width = 16
    ws.cell(4, 1, "Ventana"); ws.cell(4, 2, "Instalación")
    for k, d in enumerate(DIAS_LARGO): ws.cell(4, 3 + k, d)
    for c in range(1, 10):
        x = ws.cell(4, c); x.font = Font(name=F, size=11, bold=True, color="FFFFFF"); x.fill = PatternFill("solid", fgColor=COL["OSCURO"]); x.alignment = ctr
    ws.row_dimensions[4].height = 26
    blanco = Side(style="thin", color="FFFFFF"); azul = Side(style="thin", color="9FB8D0")
    for w, (v, nom, horas) in enumerate(VENT):
        top = 5 + w * 3
        ws.merge_cells(start_row=top, start_column=1, end_row=top + 2, end_column=1)
        x = ws.cell(top, 1, f"{nom}\n{horas}"); x.font = Font(name=F, size=11, bold=True, color=COL["OSCURO"]); x.alignment = ctr
        for i, ins in enumerate(INST):
            ws.cell(top + i, 1).fill = PatternFill("solid", fgColor=COL["SUAVE"])
            y = ws.cell(top + i, 2, f"{ins}  {INST_LARGO[ins]}"); y.font = Font(name=F, size=10, color=COL["OSCURO"])
            y.alignment = Alignment(vertical="center", indent=1); y.fill = PatternFill("solid", fgColor=COL["SUAVE"])
            ws.row_dimensions[top + i].height = 42
    for (f, k), (txt, col, tin, b, alto) in celdas(asig).items():
        if alto == 0: 
            ws.cell(5 + f, 3 + k).fill = PatternFill("solid", fgColor=COL[col]); continue
        r, c = 5 + f, 3 + k
        if alto > 1: ws.merge_cells(start_row=r, start_column=c, end_row=r + alto - 1, end_column=c)
        for j in range(alto):
            z = ws.cell(r + j, c); z.fill = PatternFill("solid", fgColor=COL[col])
            sd = azul if col == "LOTE" else blanco; z.border = Border(left=sd, right=sd, top=sd, bottom=sd)
        z = ws.cell(r, c, ("         " + txt) if b else txt); z.font = Font(name=F, size=12 if b else 11, bold=col != "LOTE", color=tin); z.alignment = ctr
        if b:
            img = XImg(ban[b]); img.width, img.height = 30, 20
            fila = r - 1 + (alto - 1) // 2
            img.anchor = OneCellAnchor(_from=AnchorMarker(col=c - 1, colOff=pixels_to_EMU(28), row=fila, rowOff=pixels_to_EMU(18)),
                                       ext=XDRPositiveSize2D(pixels_to_EMU(30), pixels_to_EMU(20)))
            ws.add_image(img)
    lr = 16
    ws.cell(lr, 1, "Leyenda").font = Font(name=F, size=11, bold=True, color=COL["OSCURO"])
    for n, (k, t) in enumerate([("GT", "Compañía de GT (bandera y letra)"), ("CAB", "CAB"), ("ART", "ART"), ("EMPATE", "Empate: decide Balú"), ("LOTE", "Uso libre, salvo petición"), ("LIBRE", "Uso libre")]):
        ws.cell(lr + 1 + n, 1).fill = PatternFill("solid", fgColor=COL[k]); ws.cell(lr + 1 + n, 2, t).font = Font(name=F, size=10, color="333333")
    ws.page_setup.orientation = "landscape"; ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.fitToWidth = ws.page_setup.fitToHeight = 1; ws.sheet_properties.pageSetUpPr.fitToPage = True
    wb.save(ruta)


def pdf(asig, semana, ruta, ban):
    W, H = landscape(A4); c = canvas.Canvas(ruta, pagesize=(W, H)); c.setTitle(f"Deporte semanal · Semana {semana}")
    hx = lambda k: HexColor("#" + COL.get(k, k))
    m = 36
    c.setFillColor(hx("OSCURO")); c.setFont("Helvetica-Bold", 20); c.drawString(m, H - 48, f"DEPORTE SEMANAL · SEMANA {semana}")
    c.setFillColor(HexColor("#666666")); c.setFont("Helvetica", 9.5)
    c.drawString(m, H - 64, "Asignación de G · C · N   |   Fijas de CAB y ART   |   Lo que no está asignado es de uso libre")
    wv, wi = 92, 132; wd = (W - 2 * m - wv - wi) / 7; hh, hr = 24, 40
    y0 = H - 90
    c.setFillColor(hx("OSCURO")); c.rect(m, y0 - hh, W - 2 * m, hh, stroke=0, fill=1)
    c.setFillColor(HexColor("#FFFFFF")); c.setFont("Helvetica-Bold", 10)
    for t, x, w in [("Ventana", m, wv), ("Instalación", m + wv, wi)] + [(d, m + wv + wi + k * wd, wd) for k, d in enumerate(DIAS_LARGO)]:
        c.drawCentredString(x + w / 2, y0 - hh + 8, t)
    yt = y0 - hh
    for w, (v, nom, horas) in enumerate(VENT):
        top = yt - w * 3 * hr
        c.setFillColor(hx("SUAVE")); c.rect(m, top - 3 * hr, wv + wi, 3 * hr, stroke=0, fill=1)
        c.setFillColor(hx("OSCURO")); c.setFont("Helvetica-Bold", 10); c.drawCentredString(m + wv / 2, top - 1.5 * hr + 3, nom)
        c.setFont("Helvetica", 9); c.drawCentredString(m + wv / 2, top - 1.5 * hr - 9, horas)
        for i, ins in enumerate(INST):
            c.setFont("Helvetica", 9); c.drawString(m + wv + 6, top - i * hr - hr / 2 - 3, f"{ins}  {INST_LARGO[ins]}")
    for (f, k), (txt, col, tin, b, alto) in celdas(asig).items():
        if alto == 0: continue
        x = m + wv + wi + k * wd; ytop = yt - f * hr; h = alto * hr
        c.setFillColor(hx(col)); c.setStrokeColor(HexColor("#9FB8D0") if col == "LOTE" else HexColor("#FFFFFF")); c.setLineWidth(1)
        c.rect(x + 1, ytop - h + 1, wd - 2, h - 2, stroke=1, fill=1)
        cy = ytop - h / 2
        if b:
            bw, bh = 33, 22
            c.drawImage(ban[b], x + wd / 2 - bw - 3, cy - bh / 2, bw, bh); c.setStrokeColor(HexColor("#FFFFFF")); c.rect(x + wd / 2 - bw - 3, cy - bh / 2, bw, bh, stroke=1, fill=0)
            c.setFillColor(hx(tin)); c.setFont("Helvetica-Bold", 14); c.drawString(x + wd / 2 + 4, cy - 5, txt)
        elif txt:
            c.setFillColor(hx(tin)); c.setFont("Helvetica-Bold" if col != "LIBRE" else "Helvetica", 10.5); c.drawCentredString(x + wd / 2, cy - 4, txt)
    for w in (1, 2):  # separación entre ventanas
        yy = yt - w * 3 * hr; c.setStrokeColor(HexColor("#FFFFFF")); c.setLineWidth(3); c.line(m, yy, W - m, yy)
    ly = yt - 9 * hr - 26
    c.setFillColor(hx("OSCURO")); c.setFont("Helvetica-Bold", 10); c.drawString(m, ly, "Leyenda")
    x = m + 60
    for k, t in [("GT", "Compañía de GT"), ("CAB", "CAB"), ("ART", "ART"), ("EMPATE", "Empate: decide Balú"), ("LOTE", "Uso libre, salvo petición"), ("LIBRE", "Uso libre")]:
        c.setFillColor(hx(k)); c.setStrokeColor(HexColor("#9FB8D0")); c.rect(x, ly - 2, 14, 10, stroke=1 if k == "LOTE" else 0, fill=1)
        c.setFillColor(HexColor("#333333")); c.setFont("Helvetica", 9); c.drawString(x + 19, ly, t); x += 30 + c.stringWidth(t, "Helvetica", 9)
    c.showPage(); c.save()


if __name__ == "__main__":
    asig = json.load(open(sys.argv[1])); semana = sys.argv[2]; dst = sys.argv[3]
    os.makedirs(dst, exist_ok=True); ban = banderas()
    base = os.path.join(dst, f"Asignacion_semana_{semana}")
    excel(asig, semana, base + ".xlsx", ban); pdf(asig, semana, base + ".pdf", ban)
    print("guardado", base + ".xlsx", base + ".pdf")

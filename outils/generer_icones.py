"""Génère les icônes PNG de l'application (sans dépendance externe).

Usage : python3 outils/generer_icones.py
"""
import struct
import zlib
from pathlib import Path

FOND = (15, 110, 100)
BLANC = (255, 255, 255)
SORTIE = Path(__file__).resolve().parent.parent / "icones"


def png(chemin, taille, pixels):
    lignes = b"".join(b"\x00" + bytes(c for px in ligne for c in px) for ligne in pixels)

    def bloc(type_, data):
        return struct.pack(">I", len(data)) + type_ + data + struct.pack(">I", zlib.crc32(type_ + data))

    contenu = b"\x89PNG\r\n\x1a\n"
    contenu += bloc(b"IHDR", struct.pack(">IIBBBBB", taille, taille, 8, 6, 0, 0, 0))
    contenu += bloc(b"IDAT", zlib.compress(lignes, 9))
    contenu += bloc(b"IEND", b"")
    chemin.write_bytes(contenu)


def dans_rect_arrondi(x, y, x0, y0, x1, y1, r):
    if not (x0 <= x <= x1 and y0 <= y <= y1):
        return False
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def icone(taille, plein_cadre):
    """Un bus vu de face, blanc sur fond vert. plein_cadre : version « maskable »."""
    s = taille / 512
    marge = 0 if plein_cadre else 0
    rayon_fond = 0 if plein_cadre else 112 * s
    zoom = 0.72 if plein_cadre else 1.0  # la zone sûre d'une icône maskable est réduite

    def u(v):  # coordonnées de dessin (base 512) centrées et mises à l'échelle
        return (256 + (v - 256) * zoom) * s

    formes_blanches = [
        (u(136), u(104), u(376), u(368), 40 * s * zoom),   # carrosserie
        (u(160), u(380), u(208), u(420), 10 * s * zoom),   # roue gauche
        (u(304), u(380), u(352), u(420), 10 * s * zoom),   # roue droite
    ]
    formes_vertes = [
        (u(164), u(150), u(348), u(262), 18 * s * zoom),   # pare-brise
        (u(196), u(122), u(316), u(136), 6 * s * zoom),    # girouette
        (u(170), u(300), u(206), u(330), 14 * s * zoom),   # phare gauche
        (u(306), u(300), u(342), u(330), 14 * s * zoom),   # phare droit
    ]

    pixels = []
    for y in range(taille):
        ligne = []
        for x in range(taille):
            px, py = x + 0.5, y + 0.5
            if not dans_rect_arrondi(px, py, marge, marge, taille - marge, taille - marge, rayon_fond):
                ligne.append((0, 0, 0, 0))
                continue
            couleur = FOND
            if any(dans_rect_arrondi(px, py, *f) for f in formes_blanches):
                couleur = BLANC
                if any(dans_rect_arrondi(px, py, *f) for f in formes_vertes):
                    couleur = FOND
            ligne.append((*couleur, 255))
        pixels.append(ligne)
    return pixels


SORTIE.mkdir(exist_ok=True)
png(SORTIE / "icone-192.png", 192, icone(192, False))
png(SORTIE / "icone-512.png", 512, icone(512, False))
png(SORTIE / "icone-512-maskable.png", 512, icone(512, True))
print("Icônes générées dans", SORTIE)

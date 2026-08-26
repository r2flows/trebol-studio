#!/usr/bin/env python3
"""Sella cada referencia a /assets/ con un hash del contenido del archivo.

Los assets se sirven con `Cache-Control: immutable`, que le dice al navegador
que no revalide durante un anio. Ese contrato solo es valido si la URL cambia
cuando cambia el archivo: si no, quien ya visito el sitio se queda con la
version vieja. Este script mantiene esa invariante.

Correr despues de tocar cualquier cosa en public/assets/.
"""
import hashlib, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
HTML = ROOT / "public" / "index.html"
ASSETS = ROOT / "public" / "assets"

html = HTML.read_text(encoding="utf-8")
digests = {}


def stamp(m):
    path, name = m.group(1), m.group(2)
    f = ASSETS / name
    if not f.exists():
        sys.exit(f"referencia rota: {path} no existe en public/assets/")
    if name not in digests:
        digests[name] = hashlib.md5(f.read_bytes()).hexdigest()[:8]
    return f'{path}?v={digests[name]}'


# captura la ruta con o sin ?v= previo, para que el script sea idempotente
html, n = re.subn(r'(/assets/([A-Za-z0-9._-]+))(?:\?v=[0-9a-f]{8})?', stamp, html)

HTML.write_text(html, encoding="utf-8")
print(f"{n} referencias selladas, {len(digests)} archivos:")
for name, d in sorted(digests.items()):
    print(f"  {name:<24} {d}")

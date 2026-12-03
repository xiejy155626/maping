"""Package source + cached data and an independently runnable static site.
No credentials, Git metadata, dependencies or development state are included.
"""
import pathlib,zipfile
ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT.parent
excluded={'.git','node_modules','dist','.taste-skill','__pycache__'}
with zipfile.ZipFile(OUT/'upstream-atlas-source.zip','w',zipfile.ZIP_DEFLATED,compresslevel=8) as z:
 for p in ROOT.rglob('*'):
  rel=p.relative_to(ROOT)
  if p.is_file() and not set(rel.parts)&excluded and p.suffix not in ['.pyc','.tsbuildinfo','.log']:z.write(p,'upstream-atlas/'+rel.as_posix())
with zipfile.ZipFile(OUT/'upstream-atlas-site.zip','w',zipfile.ZIP_DEFLATED,compresslevel=8) as z:
 for p in (ROOT/'dist').rglob('*'):
  if p.is_file():z.write(p,p.relative_to(ROOT/'dist').as_posix())
 z.writestr('START.txt','Open a terminal in this extracted folder and run:\npython -m http.server 8080\nThen visit http://localhost:8080/\nDo not open index.html via file://.\nThe site includes real NASA imagery and hydrology presets; Esri online layers require network access.\n')
for name in ['upstream-atlas-source.zip','upstream-atlas-site.zip']:print(name,round((OUT/name).stat().st_size/1e6,2),'MB')

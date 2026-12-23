import base64
import json
from zipfile import ZipFile, ZIP_DEFLATED
from pathlib import Path
base = Path(__file__).resolve().parent

# URLs opened directly from disk have opaque origins. Inline the
# GPU textures to allow a fully offline WebGL launch without a local server.
textures = {k:'data:image/png;base64,'+base64.b64encode((base/(k+'.png')).read_bytes()).decode()
            for k in ('turf','valley','summits','meadow')}
(base/'scenery.js').write_text('const scenery='+json.dumps(textures)+';\n')
files = ['index.html','fonts.js','Knewave-OFL.txt','TradeWinds-OFL.txt','audio.js','training.js','setup.js','game.js','washi.png','falls.jpg','court.jpg','battle.js','paint.js','gauges.js',
         'three.min.js','three-LICENSE.txt','scenery.js','court.js','glen.js','world.js','heads.js',
         'rig.js','motion.js','direction.js','susanoo.js','planetfilm.js','kirin.js','effects.js','lighting.js','composite.js','arena.js','cinema.js','controls.js','online.js','netcode.js','direct.js','session.js',
         'sounds/bank.js','arena.png','cover.png','logo.png','art/1.png','Play Guide.txt']
dist = base.parent / 'dist'
dist.mkdir(exist_ok=True)
with ZipFile(dist / 'Flashpoint.zip', 'w', compression=ZIP_DEFLATED, compresslevel=2) as bundle:
    for path in files:
        bundle.write(base / path, 'Flashpoint/' + path)

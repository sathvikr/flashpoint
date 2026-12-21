"""Build the offline macOS app from this checkout with Apple's Command Line Tools."""
import ast
import base64
import json
from html.parser import HTMLParser
from pathlib import Path
import plistlib
import shutil
import subprocess
import tempfile

MAC = Path(__file__).resolve().parent
GAME = MAC.parent
DEST = GAME.parent / 'dist'
BUNDLE = 'local.flashpoint.arena'
TARGET = '13.0'


def run(*args):
    subprocess.run([str(a) for a in args], check=True)


class Scripts(HTMLParser):
    def __init__(self):
        super().__init__()
        self.sources = set()

    def handle_starttag(self, tag, attrs):
        if tag == 'script':
            name = dict(attrs).get('src')
            if name:
                self.sources.add(name)


def copy_game(out):
    # Respect the same manifest as the web package without executing the
    # browser packager or touching any files in the source tree.
    parser = Scripts()
    entry = (GAME/'index.html').read_text()
    parser.feed(entry)
    tree = ast.parse((GAME/'package.py').read_text())
    manifest = next(node.value for node in tree.body if isinstance(node, ast.Assign)
                    and getattr(node.targets[0], 'id', '') == 'files')
    names = set(ast.literal_eval(manifest)) | parser.sources
    for name in sorted(names - {'index.html', 'scenery.js'}):
        source = (GAME/name).resolve()
        if not source.is_relative_to(GAME) or not source.is_file():
            raise ValueError(f'Expected a bundled local asset for {name}')
        target = out/source.relative_to(GAME)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)

    if 'scenery.js' in names:
        textures = {key: 'data:image/png;base64,' +
                    base64.b64encode((GAME/(key+'.png')).read_bytes()).decode('ascii')
                    for key in ('valley', 'turf', 'summits', 'meadow')}
        (out/'scenery.js').write_text('const scenery=' + json.dumps(textures) + ';\n')

    policy = ("default-src 'none'; img-src file: data:; style-src 'unsafe-inline'; "
              "script-src file:; media-src file: data: blob:; font-src file:; "
              "connect-src wss://flashpoint-rooms-production.up.railway.app; form-action 'none'; base-uri 'none'")
    meta = '<meta http-equiv="Content-Security-Policy" content="' + policy + '">'
    if '<head>' not in entry:
        raise ValueError('Expected the game HTML to contain a head element')
    (out/'index.html').write_text(entry.replace('<head>', '<head>\n    ' + meta, 1))


def build(work):
    app = work/'Flashpoint.app'
    contents = app/'Contents'
    resources = contents/'Resources'
    web = resources/'Game'
    binary = contents/'MacOS'/'Flashpoint'
    archive = work/'Flashpoint-Mac.zip'
    web.mkdir(parents=True)
    binary.parent.mkdir()
    copy_game(web)
    shutil.copyfile(MAC/'smoke.js', resources/'smoke.js')
    info = dict(CFBundleName='Flashpoint', CFBundleDisplayName='Flashpoint',
                CFBundleExecutable='Flashpoint', CFBundleIdentifier=BUNDLE,
                CFBundlePackageType='APPL', CFBundleInfoDictionaryVersion='6.0',
                CFBundleIconFile='Flashpoint.icns', CFBundleDevelopmentRegion='en',
                CFBundleShortVersionString='3.6.1', CFBundleVersion='21',
                LSApplicationCategoryType='public.app-category.action-games',
                LSMinimumSystemVersion=TARGET, NSHighResolutionCapable=True,
                NSSupportsAutomaticGraphicsSwitching=True)
    (contents/'Info.plist').write_bytes(plistlib.dumps(info))

    icons = work/'Flashpoint.iconset'
    icons.mkdir()
    cache = Path(tempfile.gettempdir())/'flash-mac-cache'
    print('Painting icon and compiling both CPU architectures…', flush=True)
    run('xcrun', 'swift', '-module-cache-path', cache, MAC/'icon.swift', icons)
    run('iconutil', '-c', 'icns', icons, '-o', resources/'Flashpoint.icns')
    binaries = []
    for cpu in ('arm64', 'x86_64'):
        thin = work/cpu
        run('xcrun', 'swiftc', '-O', '-module-cache-path', cache,
            '-target', cpu+'-apple-macos'+TARGET, MAC/'main.swift', '-o', thin)
        binaries.append(thin)
    run('xcrun', 'lipo', '-create', *binaries, '-output', binary)
    binary.chmod(0o755)
    run('codesign', '--force', '--sign', '-', '--timestamp=none', app)
    run('codesign', '--verify', '--strict', '--deep', '--verbose=2', app)
    run('ditto', '-c', '-k', '--norsrc', '--keepParent', app, archive)

    # Replace a previous build only after the complete new bundle passed
    # signature verification. Keep unrelated applications untouched.
    destination = DEST/app.name
    if destination.exists():
        old = plistlib.loads((destination/'Contents/Info.plist').read_bytes())
        if old.get('CFBundleIdentifier') != BUNDLE or destination.is_symlink():
            raise ValueError('Refusing to overwrite an unrelated app')
        destination.rename(work/'Previous.app')
    app.rename(destination)
    archive.replace(DEST/archive.name)
    print(destination)
    print(DEST/archive.name)


if __name__ == '__main__':
    DEST.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=MAC) as temporary:
        build(Path(temporary))

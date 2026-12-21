"""Capture the native game's real training camera at a fixed simulation tick.

Run python3 game/mac/review.py --fighter 0 or --fighter 2 --movie. Captures
go under dist/review. The optional silent, constant 60 Hz movie needs ffmpeg.
This is an art review, independent of the real-time performance smoke test.
"""

import argparse
import base64
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

import build

ROSTER = ('minato', 'whis', 'sasuke', 'itachi')


def prepare(root, config):
    contents = root/'Review.app'/'Contents'
    bundle = contents/'Resources'
    web = bundle/'Game'
    binary = contents/'MacOS'/'Flashpoint'
    binary.parent.mkdir(parents=True)
    web.mkdir(parents=True)
    build.copy_game(web)
    # Local file URLs taint the HUD canvas in WebKit. Only the review copy
    # embeds the same files so the two layers can be saved together.
    entry = web/'game.js'
    code = entry.read_text()
    for asset in ('cover.png', 'arena.png', 'logo.png', 'art/1.png'):
        data = base64.b64encode((web/asset).read_bytes()).decode()
        code = code.replace(repr(asset), repr('data:image/png;base64,' + data))
    entry.write_text(code)
    script = (build.MAC/'review.js').read_text()
    (bundle/'smoke.js').write_text('const review=' + json.dumps(config) + ';\n' + script)
    # A full movie serializes hundreds of frames through the test bridge.
    # Give the recorder its own timeout without relaxing the release test.
    host = root/'main.swift'
    host.write_text((build.MAC/'main.swift').read_text()
                    .replace('.now() + 45', '.now() + 240')
                    .replace('within 45 seconds', 'within 240 seconds'))
    build.run('xcrun', 'swiftc', host, '-o', binary)
    return binary


def record(binary, output, config):
    movie = config['movie']
    wanted = range(config['length']) if movie else sorted(set(config['ticks']))
    encoder = None
    if movie:
        encoder = subprocess.Popen([
            'ffmpeg', '-loglevel', 'error', '-y', '-framerate', '60', '-f', 'image2pipe',
            '-c:v', 'mjpeg', '-i', 'pipe:0', '-an', '-c:v', 'libx264', '-preset', 'veryfast',
            '-crf', '15', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', output/'play.mp4',
        ], stdin=subprocess.PIPE)
    count = 0
    try:
        with subprocess.Popen([binary, '--smoke-test'], stdout=subprocess.PIPE) as game:
            for line in game.stdout:
                if line.startswith(b'REVIEW '):
                    _, tick, image = line.split()
                    if count >= len(wanted) or int(tick) != wanted[count]:
                        game.terminate()
                        raise SystemExit(f'Unexpected frame {int(tick)} at sample {count}.')
                    data = base64.b64decode(image, validate=True)
                    if encoder:
                        encoder.stdin.write(data)
                    else:
                        (output/f'{int(tick):04}.png').write_bytes(data)
                    count += 1
                else:
                    print(line.decode(), end='', flush=True)
            if game.wait() or count != len(wanted):
                raise SystemExit(f'Review stopped after {count} of {len(wanted)} frames.')
    finally:
        if encoder:
            encoder.stdin.close()
            if encoder.wait():
                raise SystemExit('Encoding failed.')
    print(f'{count} frames in {output}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fighter', type=int, choices=range(len(ROSTER)), default=0)
    parser.add_argument('--rival', type=int, choices=range(len(ROSTER)))
    parser.add_argument('--width', type=int, choices=(1280, 1600, 1920, 2560, 3840))
    parser.add_argument('--movie', action='store_true')
    parser.add_argument('--length', type=int, default=326, help='Number of frames in a movie')
    parser.add_argument('--arena', type=int, choices=(0, 1), default=0,
                        help='0 for Cypress Falls, 1 for Fire Court')
    parser.add_argument('--clean', action='store_true', help='Use the training HUD toggle')
    parser.add_argument('--routine', choices=('approach', 'finish', 'strafe', 'special'),
                        default='approach')
    parser.add_argument('--output', type=Path)
    parser.add_argument('--ticks', type=int, nargs='+', default=[38, 74, 110, 123, 146, 179, 208, 221, 248])
    args = parser.parse_args()
    if args.rival is None:
        args.rival = 1 if args.fighter != 1 else 0
    if args.fighter == args.rival:
        parser.error('Choose two distinct fighters.')
    if min(args.ticks) < 0:
        parser.error('Ticks start at zero.')
    if args.length < 1:
        parser.error('Movies need at least one frame.')
    if args.movie and not shutil.which('ffmpeg'):
        parser.error('Install ffmpeg for --movie or omit it to save full-resolution PNGs.')
    width = args.width or (1920 if args.movie else 3840)
    config = dict(fighter=args.fighter, rival=args.rival, width=width,
                  ticks=args.ticks, movie=args.movie, length=args.length,
                  arena=args.arena, clean=args.clean, routine=args.routine)
    output = args.output or build.DEST/'review'/(ROSTER[args.fighter] + '-' + ROSTER[args.rival])
    output.mkdir(parents=True, exist_ok=True)
    build.DEST.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=build.DEST) as temp:
        binary = prepare(Path(temp), config)
        record(binary, output, config)


if __name__ == '__main__':
    main()

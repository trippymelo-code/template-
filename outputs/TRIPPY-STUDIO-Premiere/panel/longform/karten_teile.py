"""Kopiert die Originalteile der Item-Karte aus der lokalen Deadlock-Installation. Aufruf: karten_teile.py <Tools> <Ziel>"""
import contextlib
import json
import os
from pathlib import Path
import sys
import tempfile

sys.dont_write_bytecode = True
sys.path.append(sys.argv[1])
import library

BASE = 'panorama/images/'
FILES = {f'backer_{s}.png': f'{BASE}tooltips/items/tooltip_backer_{s}_psd' for s in ('weapon', 'vitality', 'spirit')}
FILES.update({f'mask_{s}.png': f'{BASE}tooltips/items/tooltip_backer_{s}_mask_psd' for s in ('weapon', 'vitality', 'spirit')})
FILES.update({f'header_{s}.png': f'{BASE}shop/catalog/catalog_tooltip_header_{s}_psd' for s in ('weapon', 'vitality', 'spirit')})
FILES['cooldown.png'] = BASE + 'upgrades/property_cooldown_large_psd'
FILES['cast.png'] = BASE + 'upgrades/property_cast_psd'
FILES['soul.svg'] = BASE + 'hud/icons/icon_soul'
FILES['invisible.svg'] = BASE + 'hud/modifiers/icon_invisible'
FILES['range.svg'] = BASE + 'upgrades/property_range'
for icon in ('range:distance', 'health', 'heal', 'armor_bullet_color', 'armor_alt', 'damage_bullet_color', 'melee', 'damage_magic_color',
             'spirit', 'damage_crit', 'fire_rate', 'armor_spirit_color', 'duration', 'condition_slow', 'move_speed', 'ammo_clip_size',
             'ammo_reload', 'condition_silence', 'condition_disarm', 'condition_stun', 'condition_immobilize'):
    source, _, name = icon.partition(':')
    FILES[(name or source) + '.svg'] = BASE + 'icons/properties/' + source
FONTS = ('valveoracle-semibold.ttf', 'valvepulp-bold.ttf', 'radiance-regular.otf', 'radiance-semibold.otf', 'radiance-bold.otf', 'radiance-semibolditalic.otf')

if __name__ == '__main__':
    target = Path(sys.argv[2])
    target.mkdir(parents=True, exist_ok=True)
    with contextlib.redirect_stdout(sys.stderr):
        game = library.find_game()
        missing = []
        with tempfile.TemporaryDirectory(dir=target) as tmp:
            names = [s + ('.vtex_c' if n.endswith('.png') else '.vsvg_c') for n, s in FILES.items()]
            library.cli(game, '-f', ','.join(names), '-d', '-o', tmp)
            for name, source in FILES.items():
                found = (Path(tmp) / source).with_suffix(Path(name).suffix)
                if found.is_file():
                    os.replace(found, target / name)
                else:
                    missing.append(name)
        for name in FONTS:
            source = game.parent / 'panorama/fonts' / name
            if source.is_file():
                (target / name).write_bytes(source.read_bytes())
            else:
                missing.append(name)
    # Hintergründe und Schriften sind Pflicht, einzelne Symbole dürfen nach einem Spiel-Update fehlen.
    if any(n.startswith(('backer', 'mask', 'header')) or n in FONTS for n in missing):
        raise SystemExit('Originalteile fehlen: ' + ', '.join(missing))
    (target / 'teile.json').write_text(json.dumps(dict(version=1, missing=missing)), encoding='utf8')
    print(json.dumps(dict(missing=missing)))

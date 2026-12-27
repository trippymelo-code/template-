"""Liest ein Match aus dem lokalen Steam-Zwischenspeicher. Aufruf: match_lokal.py <Match-ID> [Ordner]

Steam legt die Daten dort ab, sobald das Match in Deadlock geöffnet wurde. Gelesen wird nur, gesendet nichts.
Ausgabe: JSON wie matches/{id}/metadata, beschränkt auf die benötigten Felder; {"missing": true}, wenn nichts da ist.
"""
import bz2
import json
from pathlib import Path
import re
import sys


def varint(data, i):
    value = shift = 0
    while True:
        byte = data[i]
        i += 1
        value |= (byte & 127) << shift
        shift += 7
        if byte < 128:
            return value, i


def fields(data):
    """Protobuf-Nachricht in {Feldnummer: [Werte]} zerlegen."""
    out, i = {}, 0
    while i < len(data):
        key, i = varint(data, i)
        kind = key & 7
        if kind == 0:
            value, i = varint(data, i)
        else:
            if kind == 2:
                size, i = varint(data, i)
            elif kind in (1, 5):
                size = 8 if kind == 1 else 4
            else:
                raise ValueError('Unbekanntes Format')
            value = data[i:i + size]
            if len(value) != size:
                raise ValueError('Datei unvollständig')
            i += size
        out.setdefault(key >> 3, []).append(value)
    return out


def unpack(data):
    start = data.find(b'\x28\xb5\x2f\xfd')
    if start >= 0:
        from compression import zstd  # ab Python 3.14
        return zstd.ZstdDecompressor().decompress(data[start:])
    start = data.find(b'BZh')
    if start < 0:
        raise ValueError('Unbekannte Komprimierung')
    return bz2.BZ2Decompressor().decompress(data[start:])


def parse(data, match):
    def one(message, number, default=0):
        return message.get(number, [default])[0]
    info = fields(one(fields(one(fields(unpack(data)), 2, b'')), 2, b''))
    if one(info, 6) != match:
        raise ValueError('Falsches Match')
    players = []
    for raw in info.get(4, []):
        p = fields(raw)
        items = [fields(x) for x in p.get(4, [])]
        # Feldnummern an echten Dateien mit den Online-Daten verglichen: 1 = Zeitpunkt, 12 = Dauer bis zum Respawn.
        died = [fields(x) for x in p.get(3, [])]
        players.append(dict(account_id=one(p, 1), hero_id=one(p, 12), team=one(p, 6), kills=one(p, 8), deaths=one(p, 9),
                            assists=one(p, 10), death_details=[dict(game_time_s=one(x, 1), death_duration_s=one(x, 12)) for x in died], items=[dict(game_time_s=one(x, 1), item_id=one(x, 2)) for x in items]))
    return dict(match_info=dict(match_id=match, duration_s=one(info, 1), players=players, match_pauses=[
        dict(game_time_s=one(p, 1), pause_duration_s=one(p, 2)) for p in map(fields, info.get(14, []))]))


def cache():
    import winreg
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r'Software\Valve\Steam') as key:
        return Path(winreg.QueryValueEx(key, 'SteamPath')[0]) / 'appcache/httpcache'


if __name__ == '__main__':
    match = int(sys.argv[1])
    folder = Path(sys.argv[2]) if len(sys.argv) > 2 else cache()
    wanted = re.compile(rb'/1422450/%d_\d+\.meta\.bz2' % match)
    result, error = None, None
    for file in folder.glob('*/*'):
        try:
            # Die Adresse steht am Dateianfang; der Zwischenspeicher kann sehr groß sein.
            with file.open('rb') as f:
                head = f.read(4096)
                if not wanted.search(head):
                    continue
                data = head + f.read()
            result = parse(data, match)
            break
        except OSError:
            continue  # Steam schreibt gerade oder hat die Datei entfernt.
        except Exception as e:
            error = e
    if not result and error:
        raise SystemExit('Lokale Match-Daten nicht lesbar: ' + str(error))
    print(json.dumps(result or dict(missing=True)))

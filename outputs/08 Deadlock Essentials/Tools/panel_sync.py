"""Print a single JSON response for the local Premiere panel."""
import contextlib
import json
from pathlib import Path
import sys

sys.path.append(str(Path(__file__).resolve().parent))
import library

if __name__ == '__main__':
    key = sys.argv[1]
    with contextlib.redirect_stdout(sys.stderr):
        game = library.find_game()
        rows = library.scan(game)
        changed = 0 if key == 'check' else library.install(game, rows, key)
        packages = library.status(rows)
    print(json.dumps(dict(changed=changed, packages=packages)))

"""Check that the Source 2 Viewer CLI is set up from a local archive or a verified download."""
import io, tempfile, zipfile, hashlib
from pathlib import Path
import library

def archive():
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as z:
        for name in library.CLI_FILES:
            z.writestr(name, 'fake ' + name)
        z.writestr('extra.txt', 'not extracted')
    return buf.getvalue()

class Response(io.BytesIO):
    def __enter__(self): return self
    def __exit__(self, *a): self.close()

def run():
    original = (library.CLI, library.CLI_SHA256)
    data = archive()
    good = hashlib.sha256(data).hexdigest()
    try:
        with tempfile.TemporaryDirectory() as work:
            tools = Path(work)
            library.CLI = tools / 'Source2Viewer-CLI.exe'
            library.CLI_SHA256 = good

            # 1. local archive (old name from the manual download) is unpacked, no network
            (tools / 'cli-21.2.zip').write_bytes(data)
            def no_net(url): raise AssertionError('no download expected')
            assert library.ensure_cli(no_net) == library.CLI
            for name in library.CLI_FILES:
                assert (tools / name).read_text() == 'fake ' + name
            assert not (tools / 'extra.txt').exists()

            # 2. already set up: nothing happens
            assert library.ensure_cli(no_net) == library.CLI

            # 3. nothing there: verified download
            for p in tools.iterdir(): p.unlink()
            urls = []
            def fetch(url):
                urls.append(url)
                return Response(data)
            library.ensure_cli(fetch)
            assert urls == [library.CLI_URL] and library.CLI.is_file()
            assert (tools / 'cli-windows-x64.zip').is_file()

            # 4. damaged download is rejected and leaves nothing behind
            for p in tools.iterdir(): p.unlink()
            try:
                library.ensure_cli(lambda url: Response(b'broken'))
                raise AssertionError('damaged download accepted')
            except RuntimeError as exc:
                assert 'Pruefsumme' in str(exc)
            assert list(tools.iterdir()) == []

            # 5. a wrong local archive is ignored and replaced by the download
            (tools / 'cli-21.2.zip').write_bytes(b'wrong')
            urls.clear()
            library.ensure_cli(fetch)
            assert urls == [library.CLI_URL] and library.CLI.is_file()
    finally:
        library.CLI, library.CLI_SHA256 = original
    assert original[0].name == 'Source2Viewer-CLI.exe'
    assert library.CLI_URL.endswith('/21.2/cli-windows-x64.zip')
    print('OK cli')

if __name__ == '__main__':
    run()

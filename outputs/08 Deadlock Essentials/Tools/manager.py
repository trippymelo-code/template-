"""Local UI for the asset library. Only serve catalogued PNGs and the panel."""
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import secrets, time, threading, webbrowser, json
from urllib.parse import unquote
from library import ROOT, catalog, find_game, scan, status, install, media_path

def version():
    return tuple((Path(__file__).parent/name).stat().st_mtime_ns for name in ('manager.py','library.py','../Start.html'))

BUILD=version()

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def send(self,data,kind='application/json',code=200):
        self.send_response(code)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Frame-Options','DENY')
        self.end_headers()
        self.wfile.write(data)

    def route(self):
        if self.headers.get('Host')==self.server.host and self.path.startswith(self.server.prefix):
            self.server.last=time.monotonic()
            return unquote(self.path[len(self.server.prefix):])
        return None

    def do_GET(self):
        route=self.route()
        if route=='':
            return self.send((ROOT/'Start.html').read_bytes(),'text/html; charset=utf-8')
        if route=='catalog.js':
            return self.send((ROOT/route).read_bytes(),'text/javascript; charset=utf-8')
        if route in self.server.images:
            path=(ROOT/route).resolve()
            if media_path(path) and path.suffix=='.png' and path.is_file():
                return self.send(path.read_bytes(),'image/png')
        self.send_error(404)

    def do_POST(self):
        key=self.route()
        if (not key or self.headers.get('Origin')!='http://'+self.server.host
                or self.headers.get('X-Local')!='1'):
            return self.send_error(403)
        if not self.server.lock.acquire(False):
            return self.send(b'{}',code=409)
        try:
            if version()!=BUILD:
                raise RuntimeError('Neue Version vorhanden. Bitte Paketmanager.cmd neu starten.')
            vpk=find_game()
            rows=scan(vpk)
            count=0 if key=='check' else install(vpk,rows,key)
            assets=catalog()
            self.server.images={a['file'] for a in assets}
            self.send(json.dumps(dict(packages=status(rows),assets=assets,changed=count)).encode())
        except Exception as exc:
            print(exc)
            self.send(json.dumps(dict(error=str(exc)[:240])).encode(),code=500)
        finally:
            self.server.lock.release()

def create():
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    server.host='127.0.0.1:'+str(server.server_port)
    server.prefix='/'+secrets.token_urlsafe(24)+'/'
    server.images={a['file'] for a in catalog()}
    server.lock=threading.Lock()
    server.timeout=2
    server.last=time.monotonic()
    return server

if __name__=='__main__':
    from library import ensure_cli
    ensure_cli()
    with create() as server:
        url='http://'+server.host+server.prefix
        print('Deadlock Essentials | Zum Beenden dieses Fenster schliessen.\n',url,flush=True)
        webbrowser.open(url)
        while time.monotonic()-server.last<3600 or server.lock.locked():
            server.handle_request()

"""Exercise package installation in a disposable library using the local game."""
import tempfile, threading, json, shutil
from http.client import HTTPConnection
from pathlib import Path
import library, manager

def run():
    original = library.ROOT
    with tempfile.TemporaryDirectory() as work:
        root=Path(work)
        (root/'Tools').mkdir()
        shutil.copy(original/'Start.html',root)
        manager.ROOT=library.ROOT=root
        with manager.create() as server:
            threading.Thread(target=server.serve_forever,daemon=True).start()
            def call(key, origin=True):
                client=HTTPConnection(server.host,timeout=60)
                headers={'Origin':'http://'+server.host,'X-Local':'1'} if origin else {}
                client.request('POST',server.prefix+key,headers=headers)
                response=client.getresponse()
                assert response.status==(200 if origin else 403),response.read()
                return json.loads(response.read()) if origin else None
            try:
                call('all',False)
                initial=call('check')
                assert not initial['assets']
                sizes={k:v['total'] for k,v in initial['packages'].items()}
                count=sum(sizes.values())
                items=sum(v for k,v in sizes.items() if k.startswith('items_'))
                haze=call('hero_haze')
                assert haze['changed']==8 and len(haze['assets'])==8
                file=root/haze['assets'][0]['file']
                file.rename(file.with_suffix('.backup'))
                assert call('hero_haze')['changed']==1 and file.exists()
                one=call('items_weapon')
                assert one['changed']==sizes['items_weapon']
                bundle=call('items')
                assert bundle['changed']==items-sizes['items_weapon']
                assert len(bundle['assets'])==items+8
                from urllib.parse import quote
                for a in bundle['assets']:
                    if a.get('kind')!='item':
                        continue
                    assert a['file'].startswith('Items/'+a['group']+'/')
                    assert Path(a['file']).parent==Path('Items')/a['group']
                    assert (a['group']=='Legendary') == (a['brawl'] and a['tier']==5)
                    assert library.valid(a)
                sample=bundle['assets'][0]
                client=HTTPConnection(server.host,timeout=10)
                client.request('GET',server.prefix+quote(sample['file']))
                assert client.getresponse().read()==(root/sample['file']).read_bytes()
                miss=root/sample['file']
                miss.rename(miss.with_suffix('.backup'))
                assert call('items')['changed']==1 and miss.exists()
                full=call('all')
                assert full['changed']==count-items-8
                assert len(full['assets'])==count
                assert call('all')['changed']==0
                rows=library.scan(library.find_game())
                new=next(r for r in rows if r.get('kind')=='item')
                before=[r for r in rows if r!=new]
                library.install(library.find_game(),before,'items')
                assert library.status(rows)[new['id']]['count']==sizes[new['id']]-1
                assert call('items')['changed']==1
                assert call('items')['changed']==0
                print('OK',count,len(full['assets']))
            finally:
                server.shutdown()
                manager.ROOT=library.ROOT=original

if __name__=='__main__':
    run()

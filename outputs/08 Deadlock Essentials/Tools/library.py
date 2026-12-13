from pathlib import Path
import hashlib, json, os, re, subprocess, tempfile, struct

ROOT = Path(__file__).resolve().parents[1]
CLI = ROOT / 'Tools/Source2Viewer-CLI.exe'
def find_game():
    steam = Path(os.environ.get('ProgramFiles(x86)', r'C:\Program Files (x86)')) / 'Steam'
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r'Software\Valve\Steam') as key:
            steam = Path(winreg.QueryValueEx(key, 'SteamPath')[0])
    except OSError:
        pass
    libraries = [steam]
    config = steam / 'steamapps/libraryfolders.vdf'
    if config.is_file():
        libraries.extend(Path(x.replace('\\\\','\\')) for x in
                         re.findall(r'"path"\s+"([^"]+)"', config.read_text(encoding='utf8')))
    for library in libraries:
        vpk = library / 'steamapps/common/Deadlock/game/citadel/pak01_dir.vpk'
        if vpk.is_file():
            return vpk
    raise FileNotFoundError('Deadlock in keiner Steam-Bibliothek gefunden.')

def publish(path, content):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(content)
    os.replace(tmp.name, path)



CLI_VERSION = '21.2'
CLI_URL = ('https://github.com/ValveResourceFormat/ValveResourceFormat/releases/download/'
           + CLI_VERSION + '/cli-windows-x64.zip')
CLI_SHA256 = 'baf2c34a5d6a7b8424a9f67444823871bdf585f3a3be8d1bd1c2e92974da41ba'
CLI_FILES = ('Source2Viewer-CLI.exe', 'libSkiaSharp.dll', 'spirv-cross.dll', 'THIRD_PARTY_NOTICES.txt')
CLI_ARCHIVES = ('cli-windows-x64.zip', 'cli-' + CLI_VERSION + '.zip')

def sha256(path):
    digest = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            digest.update(chunk)
    return digest.hexdigest()

def download_cli(target, fetch=None):
    """Load the pinned official Source 2 Viewer CLI archive into target."""
    if fetch is None:
        from urllib.request import urlopen
        fetch = lambda url: urlopen(url, timeout=120)
    print('Lade Source 2 Viewer CLI', CLI_VERSION, '(ca. 68 MB) ...', flush=True)
    tmp = target.with_suffix('.part')
    try:
        with fetch(CLI_URL) as response, open(tmp, 'wb') as out:
            while True:
                chunk = response.read(1 << 20)
                if not chunk:
                    break
                out.write(chunk)
        if sha256(tmp) != CLI_SHA256:
            raise RuntimeError('Download von Source 2 Viewer CLI ist beschaedigt (Pruefsumme falsch).')
        os.replace(tmp, target)
    finally:
        if tmp.exists():
            tmp.unlink()

def ensure_cli(fetch=None):
    """Make sure Source2Viewer-CLI.exe sits in Tools: unpack a local archive or download it."""
    tools = CLI.parent
    if all((tools / name).is_file() for name in CLI_FILES[:3]):
        return CLI
    import zipfile
    archive = next((tools / n for n in CLI_ARCHIVES
                    if (tools / n).is_file() and sha256(tools / n) == CLI_SHA256), None)
    if archive is None:
        archive = tools / CLI_ARCHIVES[0]
        download_cli(archive, fetch)
    with zipfile.ZipFile(archive) as z:
        for name in CLI_FILES:
            data = z.read(name)
            publish(tools / name, data)
    print('Source 2 Viewer CLI', CLI_VERSION, 'eingerichtet.', flush=True)
    return CLI

def cli(vpk, *args):
    ensure_cli()
    return subprocess.check_output([CLI, '-i', vpk, *args], stderr=subprocess.STDOUT,
                                   timeout=150).decode('utf8','replace')

def blocks(path):
    parts = re.split(r'(?m)^\t(\w+) = *\n',path.read_text(encoding='utf8'))
    return dict(zip(parts[1::2],parts[2::2]))

def plan(vpk, folder, index):
    names={}
    for stem in ('citadel_gc_hero_names','citadel_heroes'):
        txt=vpk.parent/f'resource/localization/{stem}/{stem}_english.txt'
        names.update(re.findall(r'(?m)^\s*"(\w+)(?::n)?"\s+"([^"]+)"',txt.read_text(encoding='utf8')))
    abilities=blocks(folder/'scripts/abilities.vdata')
    rows=[]
    for key,body in blocks(folder/'scripts/heroes.vdata').items():
        if key in ('hero_base','hero_targetdummy') or not key.startswith('hero_'):
            continue
        if re.search(r'm_b(?:Disabled|InDevelopment|NeedsTesting|LimitedTesting) = true',body):
            continue
        hero=names.get(key,key)
        def add(text,field,group,name):
            match=re.search(field+r' = panorama:"file://\{images\}/([\w/.-]+)"',text)
            path=match[1] if match else ''
            src='panorama/images/'+path.replace('.','_')+'.vtex_c'
            if src not in index:
                print('MISSING',key,name,path)
                return
            rows.append(dict(id=key,hero=hero,group=group,name=name,source=src,crc=index[src]))
        for field,title in [('IconHeroCard','Porträt'),('TopBarVertical','Hochformat'),
                            ('IconImageSmall','Profil'),('MinimapImage','Minimap')]:
            add(body,'m_str'+field,'Minimap' if title=='Minimap' else 'Porträts',title)
        for slot,skill in re.findall(r'ESlot_Signature_([1-4]) = "(\w+)"',body):
            add(abilities.get(skill,''),'m_strAbilityImage','Fähigkeiten',names.get(skill,skill))
    return sorted(rows,key=lambda a:a['hero'].casefold())

def vpk_index(text):
    return dict(re.findall(r'(?m)^(panorama/images/\S+\.vtex_c) CRC:(\w+)',text))


def scan(vpk):
    with tempfile.TemporaryDirectory(dir=ROOT/'Tools') as tmp:
        cli(vpk,'-f','scripts/heroes.vdata_c,scripts/abilities.vdata_c','-d','-o',tmp)
        index=vpk_index(cli(vpk,'--vpk_list'))
        rows=plan(vpk,Path(tmp),index)
        items=shop_items(vpk,Path(tmp),index)
    if not rows or any(len([r for r in rows if r['id']==key])!=8 for key in {r['id'] for r in rows}):
        raise ValueError('Unvollständige Spieldaten. Katalog bleibt erhalten.')
    return items+rows

def safe(text):
    return re.sub(r'[^\w &.-]', '_',text).strip('. ')[:60] or 'Asset'

def catalog():
    path=ROOT/'catalog.json'
    return json.loads(path.read_bytes()) if path.exists() else []

def valid(item):
    path=(ROOT/item['file']).resolve()
    return (media_path(path) and path.is_file()
            and hashlib.sha256(path.read_bytes()).hexdigest()==item['sha256'])

def status(rows):
    current={identity(a):a for a in catalog() if valid(a)}
    result={}
    for row in rows:
        key=row['id']
        entry=result.setdefault(key,dict(hero=row['hero'],count=0,updates=0,total=0))
        entry['total']+=1
        old=current.get(identity(row))
        if old:
            entry['count']+=1
            if any(row[k]!=old.get(k) for k in row):
                entry['updates']+=1
    for key,entry in result.items():
        targets={identity(r) for r in rows if r['id']==key}
        entry['updates']+=sum(a['id']==key and identity(a) not in targets for a in catalog())
    return result

def install(vpk,rows,key='all'):
    choices={a['id'] for a in rows}
    if key=='items':
        choices={k for k in choices if k.startswith('items_')}
    elif key!='all':
        if key not in choices:
            raise ValueError('Unbekanntes Paket')
        choices={key}
    old=catalog()
    keep=[a for a in old if a.get('id','hero_haze') not in choices and a.get('id','hero_haze') in {r['id'] for r in rows}]
    previous={identity(a):a for a in old}
    changed=[]
    for row in rows:
        if row['id'] not in choices:
            continue
        item=previous.get(identity(row))
        if item and all(item.get(k)==v for k,v in row.items()) and valid(item):
            keep.append(item)
        else:
            changed.append(row)
    with tempfile.TemporaryDirectory(dir=ROOT/'Tools') as tmp:
        for i in range(0,len(changed),100):
            batch=changed[i:i+100]
            cli(vpk,'-f',','.join(a['source'] for a in batch),'-d','-o',tmp)
            for row in batch:
                data=(Path(tmp)/row['source']).with_suffix('.png').read_bytes()
                if not data.startswith(b'\x89PNG\r\n\x1a\n') or data[-8:-4]!=b'IEND':
                    raise ValueError(row['source'])
                w,h=struct.unpack('>II',data[16:24])
                digest=hashlib.sha256(data).hexdigest()
                hero=safe(row['hero'])
                path=ROOT/'Helden'/hero/row['group']/f"{hero} - {safe(row['name'])} - {digest[:12]}.png"
                if row.get('kind')=='item':
                    folder=ROOT/'Items'/row['group']
                    path=folder/f"{safe(row['name'])} - {digest[:12]}.png"
                if not media_path(path.resolve()):
                    raise ValueError('Ungültiger Zielordner')
                path.parent.mkdir(parents=True,exist_ok=True)
                if path.exists() and path.read_bytes()!=data:
                    raise ValueError(f'Dateikonflikt: {path.name}')
                if not path.exists():
                    publish(path,data)
                keep.append(dict(row,width=w,height=h,sha256=digest,file=path.relative_to(ROOT).as_posix()))
    order={identity(a):i for i,a in enumerate(rows)}
    keep.sort(key=lambda a:order.get(identity(a),len(rows)))
    content=json.dumps(keep,ensure_ascii=False,indent=2).encode()
    publish(ROOT/'catalog.json',content)
    publish(ROOT/'catalog.js',b'window.assets = '+content+b';\n')
    return len(changed)


def shop_items(vpk, folder, index):
    text=(vpk.parent/'resource/localization/citadel_gc_mod_names/citadel_gc_mod_names_english.txt').read_text(encoding='utf8')
    names=dict(re.findall(r'(?m)^\s*"(\w+)"\s+"([^"]+)"',text))
    slots={'WeaponMod':'Weapon','Armor':'Vitality','Tech':'Spirit'}
    result=[]
    for token,body in blocks(folder/'scripts/abilities.vdata').items():
        if re.search(r'(?m)^\t\tm_b(?:Disabled|InDevelopment) = (true|1)$',body):
            continue
        icon=re.search(r'(?m)^\t\tm_strShopIconLarge = panorama:"file://\{images\}/(items/[\w/.-]+)"',body)
        if not icon:
            continue
        slot=re.search(r'm_eItemSlotType = "EItemSlotType_(\w+)"',body)
        group=slots[slot[1]]
        source='panorama/images/'+icon[1].replace('.','_')+'.vtex_c'
        tier=re.search(r'm_iItemTier = "EModTier_(\d+)"',body)
        legendary='/brawl/' in icon[1] and tier and tier[1]=='5'
        category='Legendary' if legendary else group
        result.append(dict(id='items_'+category.lower(),hero=category,group=category,kind='item',
                           name=names.get(token,token.removeprefix('upgrade_').replace('_',' ').title()),
                           token=token,tier=int(tier[1]) if tier else 0,
                           brawl='/brawl/' in icon[1],source=source,crc=index[source]))
        if legendary:
            result[-1]['slot']=group
    if not set(slots.values()).issubset({a['group'] for a in result}):
        raise ValueError('Unvollständige Shopdaten. Katalog bleibt erhalten.')
    return sorted(result,key=lambda a:([*slots.values(),'Legendary'].index(a['group']),a['tier'],a['name']))

def identity(row):
    return row['id'],row.get('token',row['source'])

def media_path(path):
    return any(path.is_relative_to(ROOT/name) for name in ('Helden','Items'))


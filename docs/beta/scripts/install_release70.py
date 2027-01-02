#!/usr/bin/env python3
"""Trusted static-only package installer; never runs uploaded code."""
import argparse, re, stat, zipfile, pathlib, sys
MAX=64*1024*1024
EXT={'.html','.css','.js','.png','.jpg','.jpeg','.webp','.svg','.ico','.md','.txt','.py','.cmd','.command','.zip','.ps1','.json','.wav','.webmanifest','.woff','.woff2'}
def install(archive,root,channel,version):
    if not re.fullmatch(r'\d{1,4}\.\d{1,4}\.\d{1,4}'+(r'-beta\.\d{1,4}' if channel=='beta' else ''),version): raise ValueError('invalid version')
    prefix='docs/beta/' if channel=='beta' else 'docs/'
    root=pathlib.Path(root).resolve()
    selected={}
    seen=set()
    with zipfile.ZipFile(archive) as z:
        if sum(x.file_size for x in z.infolist())>MAX or len(z.infolist())>1500: raise ValueError('package size limit')
        for x in z.infolist():
            name=x.filename
            parts=name.rstrip('/').split('/')
            if not name or '\\' in name or name.startswith('/') or any(p in ('','..','.') for p in parts) or any(':' in p or '\x00' in p for p in parts): raise ValueError('unsafe path')
            if stat.S_ISLNK(x.external_attr>>16): raise ValueError('symlink not allowed')
            if x.is_dir(): continue
            if name in seen: raise ValueError('duplicate file')
            seen.add(name)
            if not name.startswith(prefix): continue
            relative=name[len(prefix):]
            if channel=='stable' and (relative.startswith('beta/') or relative=='config.js'): continue
            if relative=='config.js' or any(p.startswith('.') for p in relative.split('/')): raise ValueError('forbidden web file')
            if pathlib.PurePosixPath(relative).suffix.lower() not in EXT: raise ValueError('unsupported file '+name)
            selected[name]=z.read(x)
        index=prefix+'index.html'
        if index not in selected: raise ValueError('index missing')
        if channel=='beta' and not all(prefix+n in selected for n in ('midi-core70.js','studio70.js','midi-worker70.js','release70.js','extras70.js','bandstudio70.css')): raise ValueError('missing 7.0 assets')
        if not re.search(rb"const APP_VERSION\s*=\s*['\"]"+re.escape(version.encode())+rb"['\"]",selected[index]): raise ValueError('version mismatch')
        for name,data in selected.items():
            dest=root/name
            if root not in dest.resolve().parents or any(p.is_symlink() for p in (dest,*dest.parents) if p!=root): raise ValueError('unsafe destination')
        for name,data in selected.items():
            dest=root/name;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(data)
    return len(selected)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('archive');p.add_argument('--root',default='.');p.add_argument('--channel',choices=['stable','beta'],required=True);p.add_argument('--version',required=True);a=p.parse_args()
    try: print('Installed',install(a.archive,a.root,a.channel,a.version),'static files')
    except Exception as e: print('Rejected:',str(e),file=sys.stderr);sys.exit(1)

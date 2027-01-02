from pathlib import Path
from html.parser import HTMLParser
import tempfile, subprocess, sys
root=Path(__file__).resolve().parents[1]
class Scripts(HTMLParser):
 def __init__(self):super().__init__();self.body=None;self.items=[]
 def handle_starttag(self,tag,attrs):
  if tag=='script' and not dict(attrs).get('src') and dict(attrs).get('type','text/javascript') in ('text/javascript','module','application/javascript'):self.body=''
 def handle_data(self,data):
  if self.body is not None:self.body+=data
 def handle_endtag(self,tag):
  if tag=='script' and self.body is not None:self.items.append(self.body);self.body=None
p=Scripts();p.feed((root/'docs/beta/index.html').read_text())
with tempfile.TemporaryDirectory() as td:
 for i,s in enumerate(p.items):
  out=Path(td)/f'inline{i}.js';out.write_text(s);subprocess.run(['node','--check',str(out)],check=True)
 for f in (root/'docs/beta').glob('*.js'):subprocess.run(['node','--check',str(f)],check=True)
 print(f'PASS: {len(p.items)} inline scripts and all external JS syntax')

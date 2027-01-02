import tempfile,pathlib,zipfile,sys,importlib.util,unittest,hashlib
root=pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('installer',root/'scripts/install_release70.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class Installer(unittest.TestCase):
 def setup_package(self,z,version='7.0.0-beta.1'):
  with zipfile.ZipFile(z,'w') as f:
   for item in (root/'docs/beta').rglob('*'):
    if item.is_file():f.write(item,item.relative_to(root))
   f.writestr('README.md','release metadata ignored')
 def test_beta_does_not_change_stable(self):
  with tempfile.TemporaryDirectory() as t:
   t=pathlib.Path(t);(t/'docs').mkdir();(t/'docs/index.html').write_bytes(b'stable');(t/'docs/config.js').write_bytes(b'original-configuration')
   z=t/'package.zip';self.setup_package(z)
   n=m.install(z,t,'beta','7.0.0-beta.1');self.assertGreater(n,10)
   self.assertEqual((t/'docs/index.html').read_bytes(),b'stable');self.assertEqual((t/'docs/config.js').read_bytes(),b'original-configuration')
   self.assertEqual((t/'docs/beta/index.html').read_bytes(),(root/'docs/beta/index.html').read_bytes())
 def test_reject_traversal(self):
  with tempfile.TemporaryDirectory() as t:
   t=pathlib.Path(t);z=t/'evil.zip';self.setup_package(z)
   with zipfile.ZipFile(z,'a') as f:f.writestr('docs/beta/../../evil.txt','evil')
   with self.assertRaises(ValueError):m.install(z,t,'beta','7.0.0-beta.1')
   self.assertFalse((t/'evil.txt').exists())
 def test_reject_wrong_version(self):
  with tempfile.TemporaryDirectory() as t:
   t=pathlib.Path(t);z=t/'package.zip';self.setup_package(z)
   with self.assertRaises(ValueError):m.install(z,t,'beta','7.0.0-beta.2')
   self.assertFalse((t/'docs/beta').exists())
 def test_stable_keeps_beta_and_config(self):
  with tempfile.TemporaryDirectory() as t:
   t=pathlib.Path(t);(t/'docs/beta').mkdir(parents=True);(t/'docs/beta/index.html').write_bytes(b'beta');(t/'docs/config.js').write_bytes(b'configuration')
   z=t/'stable.zip'
   with zipfile.ZipFile(z,'w') as f:
    f.writestr('docs/index.html',"const APP_VERSION='7.0.0';");f.writestr('docs/beta/index.html','overwritten?');f.writestr('docs/config.js','forbidden change')
   self.assertEqual(m.install(z,t,'stable','7.0.0'),1)
   self.assertEqual((t/'docs/beta/index.html').read_bytes(),b'beta');self.assertEqual((t/'docs/config.js').read_bytes(),b'configuration')
if __name__=='__main__':unittest.main(verbosity=2)

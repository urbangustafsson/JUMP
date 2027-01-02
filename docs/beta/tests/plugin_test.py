import importlib.util, pathlib, unittest, io, wave, json, threading, urllib.request, urllib.error
root=pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('plugin70',root/'plugin-host/JUMP-Plugin70.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class Validate(unittest.TestCase):
 def test_events(self):
  ev,d=m.validate_events({'duration':1,'events':[[[144,60,90],0],[[128,60,0],.5]]})
  self.assertEqual(ev[1],(bytes([128,60,0]),.5));self.assertEqual(d,1)
 def test_invalid_events(self):
  for data in ([[[240,1,2],0]],[[[144,128,20],0]],[[[144,60],0]],[[[144,60,90],2]]):
   with self.assertRaises(ValueError):m.validate_events({'duration':1,'events':data})
 def test_wav(self):
  b=io.BytesIO()
  with wave.open(b,'wb') as f:f.setnchannels(1);f.setsampwidth(2);f.setframerate(44100);f.writeframes(bytes(200))
  self.assertEqual(m.wav_info(b.getvalue())[1:],(100,1,44100))
 def test_http_boundary(self):
  server=m.ThreadingHTTPServer(('127.0.0.1',0),m.Handler);old=m.PORT;m.PORT=server.server_address[1]
  thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
  try:
   def req(path,origin=m.ORIGIN,code=m.CODE,body=b'{}'):
    r=urllib.request.Request('http://127.0.0.1:'+str(m.PORT)+path,data=body,headers={'Origin':origin,'X-Bandstudio-Code':code,'Content-Type':'application/json'})
    try:
     with urllib.request.urlopen(r,timeout=3) as reply:return reply.status,json.loads(reply.read())
    except urllib.error.HTTPError as e:return e.code,None
   self.assertEqual(req('/status',origin='https://invalid.example')[0],403)
   self.assertEqual(req('/status',code='wrong')[0],401)
   self.assertEqual(req('/status')[0],200)
   self.assertEqual(req('/status',body=b'{"path":"C:/bad"}')[0],400)
   self.assertEqual(req('/render',body=b'{"duration":400,"events":[]}')[0],400)
   self.assertEqual(req('/unknown')[0],400)
  finally:server.shutdown();server.server_close();m.PORT=old
if __name__=='__main__':unittest.main(verbosity=2)

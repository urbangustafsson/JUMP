'use strict';importScripts('midi-core70.js');
self.onmessage=e=>{let {token,project}=e.data;try{const tracks=BS70.renderProject(project);self.postMessage({token,tracks},tracks.map(t=>t.data.buffer))}catch(err){self.postMessage({token,error:String(err.message||err)})}};

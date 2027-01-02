/* One light-dismiss policy. Outside clicks must begin and end outside. */
(function(root){
'use strict';
function outside(e,d){const r=d.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom}
function closeButton(d){return [...d.querySelectorAll('button')].find(b=>!b.classList.contains('corner703')&&(/^Stäng(?:\s*×)?$/i.test(b.textContent.trim())||b.dataset.close703==='true'))}
function request(d){
 if(!d.open)return false;
 const b=closeButton(d);
 if(b){if(b.disabled)return false;b.click();return true}
 const cancel=new Event('cancel',{cancelable:true});
 if(d.dispatchEvent(cancel)&&d.open){d.close('');return true}
 return false
}
function setup(d){
 if(d.dataset.dismiss703)return;d.dataset.dismiss703='yes';
 let down=false;
 d.addEventListener('pointerdown',e=>{down=e.button===0&&e.target===d&&outside(e,d)});
 d.addEventListener('pointercancel',()=>down=false);
 d.addEventListener('close',()=>down=false);
 d.addEventListener('click',e=>{const ok=down&&e.target===d&&outside(e,d);down=false;if(ok)request(d)});
 const b=closeButton(d);
 if(b&&b.dataset.close703==='true'){b.classList.add('cornerExisting703');b.title='Stäng';}
 else{
  if(b){b.dataset.close703='true';b.classList.add('redundantClose703');}
  const x=document.createElement('button');x.type='button';x.className='corner703';x.textContent='×';x.title='Stäng';x.setAttribute('aria-label','Stäng fönstret');x.addEventListener('click',()=>request(d));d.prepend(x)
 }

}
function attachPanel(p,close,ignore=()=>false){
 let down=false;
 const out=e=>!p.hidden&&!document.querySelector('dialog[open]')&&!p.contains(e.target)&&!ignore(e.target);
 document.addEventListener('pointerdown',e=>{down=e.button===0&&out(e)},true);
 document.addEventListener('pointercancel',()=>down=false,true);
 document.addEventListener('click',e=>{const ok=down&&out(e);down=false;if(ok){e.preventDefault();e.stopPropagation();close()}},true);
}
function start(){const apply=()=>document.querySelectorAll('dialog[open]').forEach(setup);apply();new MutationObserver(records=>{if(records.some(r=>r.type==='attributes'&&r.target.tagName==='DIALOG'||[...r.addedNodes].some(n=>n.nodeType===1&&(n.tagName==='DIALOG'||n.querySelector?.('dialog[open]')))))apply()}).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['open']})}
root.BSDismiss703={request,setup,attachPanel,outside};
if(typeof module!=='undefined')module.exports=root.BSDismiss703;
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start()}
})(globalThis);

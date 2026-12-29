// SPDX-License-Identifier: GPL-3.0-only
import {instrument} from './engine.js';
const $=id=>document.getElementById(id);
const say=message=>$('status').textContent=message;
const canvas=document.querySelector("canvas"),ctx=canvas.getContext("2d");
const image=ctx.createImageData(240,240);
const saveKey='sillage-bank-1';
const controls=['Scent','Breath','Wood','Motion','Trail','Concentration','Rise','Decay','Rate','Echo','BPM'];
const names=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B','C'];
let audio,node,starting,ready=false,meters=0,base=60,strip=null,stream,micTimer,micToken=0;
const held=new Map();
async function boot(){
  const response=await fetch('sillage.wasm');
  if(!response.ok)throw Error('Missing engine');
  const module=await WebAssembly.compile(await response.arrayBuffer());
  const {synth:s,gesture}=instrument(module);
  const bytes=new Uint8Array(s.memory.buffer);
  const bank=()=>new Uint8Array(s.memory.buffer,s.store(),s.bankBytes());
  try{
    const saved=JSON.parse(localStorage.getItem(saveKey));
    if(Array.isArray(saved)&&saved.length===s.bankBytes()){bank().set(saved);s.recall();}
  }catch{}
  const prev=new Uint8Array(gesture.length);
  function sync(force=false){
    if(node&&(force||gesture.some((v,i)=>v!==prev[i]))){
      node.port.postMessage(gesture);prev.set(gesture);
    }
    $('scent').selectedIndex=s.readValue(0);
    const st=s.status();
    $('rec').classList.toggle('on',!!(st&1));
    $('rec').textContent=(st&1)?'Rec '+(st>>2)+'/8':'Record';
    $('play').textContent=(st&2)?'Stop':(st>>2)?'Play '+(st>>2):'Play';
  }
  function frame(t){
    const addr=s.picture(t,meters&65535,meters>>>16);
    const d=image.data;
    for(let i=0,k=addr;i<d.length;i+=4,k+=2){
      const c=bytes[k]*256+bytes[k+1];
      d[i]=c>>8&248;d[i+1]=c>>3&252;d[i+2]=(c&31)<<3;d[i+3]=255;
    }
    ctx.putImageData(image,0,0);
    $('pad').style.setProperty('--level',Math.min(100,meters&65535)+'%');
    sync();
  }
  frame(0);
  setInterval(()=>{if(!document.hidden)frame(performance.now());},55);
  const help='Hold a key to inhale. Release to exhale.';
  function reset(){
    held.clear();strip=null;
    document.querySelectorAll('#keys .on').forEach(k=>k.classList.remove('on'));
    s.air(-1);sync();
  }
  function stopMic(){
    micToken++;
    clearInterval(micTimer);
    stream?.getTracks().forEach(t=>t.stop());
    stream=null;
    $('mic').textContent='Use mic';$('mic').classList.remove('on');
    reset();
  }
  async function enable(){
    if(ready&&audio.state==='running')return true;
    if(starting)return starting;
    starting=(async()=>{
      try{
        if(!audio)audio=new AudioContext({sampleRate:44100,latencyHint:'interactive'});
        await audio.resume();
        if(!node){
          await audio.audioWorklet.addModule('processor.js');
          node=new AudioWorkletNode(audio,'sillage',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{module}});
          node.port.onmessage=e=>{meters=e.data;};
          node.onprocessorerror=()=>say('Audio stopped. Reload this page to restart.');
          node.connect(audio.destination);
        }
        ready=true;sync(true);$('sound').textContent='Mute';say(help);
        return true;
      }catch(err){
        say('Audio unavailable. Open this page in Chrome and try again.');
        console.error(err);return false;
      }
    })();
    try{return await starting;}finally{starting=null;}
  }
  function mute(){
    stopMic();ready=false;meters=0;
    audio?.suspend().catch(()=>{});
    $('sound').textContent='Start sound';say('Tap Start sound to play.');
  }
  $('sound').disabled=false;
  $('sound').textContent='Start sound';
  $('sound').onclick=()=>ready?mute():enable();
  document.addEventListener('visibilitychange',()=>{if(document.hidden)mute();});
  window.addEventListener('pagehide',mute);
  say('Tap Start sound or hold a piano key.');
  for(let i=0;i<32;i++){
    const a=s.title(i);
    const label=String.fromCharCode(...bytes.slice(a,bytes.indexOf(0,a)));
    $('scent').add(new Option(String(i+1).padStart(2,'0')+' '+label,i));
  }
  function choose(i){s.change(0,(i+32)%32);sync();}
  choose(s.readValue(0));
  $('prev').onclick=()=>choose(s.readValue(0)-1);
  $('next').onclick=()=>choose(s.readValue(0)+1);
  $('scent').onchange=e=>choose(+e.target.value);
  canvas.onclick=e=>{
    const r=canvas.getBoundingClientRect(),y=(e.clientY-r.top)/r.height;
    if(y>.09&&y<.33)choose((s.readValue(0)&24)+Math.floor(8*(e.clientX-r.left)/r.width));
  };
  controls.forEach((name,i)=>{
    if(!i)return;
    const label=document.createElement('label');
    label.className='slider';
    label.innerHTML='<span>'+name+'<output></output></span><input type="range" min="'+(i===10?40:0)+'" max="'+(i===10?200:100)+'">';
    const f=label.querySelector('input'),o=label.querySelector('output');
    o.value=f.value=s.readValue(i);
    f.oninput=()=>{o.value=f.value;s.change(i,+f.value);sync();};
    $(i<5?'sliders':'more').append(label);
  });
  const keys=[];
  $("keys").oncontextmenu=padEvent=>padEvent.preventDefault();
  $("pad").oncontextmenu=padEvent=>padEvent.preventDefault();
  function down(i,id){
    if(held.has(id))return;
    if(strip!==null)reset();
    if(!ready)enable();
    const k=base+i;
    held.set(id,{k,i});keys[i].classList.add('on');
    s.key(k,110);sync();
  }
  function up(id){
    const h=held.get(id);if(!h)return;
    held.delete(id);
    if(![...held.values()].some(p=>p.k===h.k)){
      keys[h.i].classList.remove('on');s.key(h.k,0);sync();
    }
  }
  let white=0;
  names.forEach((name,i)=>{
    const b=document.createElement('button'),black=name.includes('#');
    b.className=black?'black':'white';
    b.textContent=name;
    b.style.left=(12.5*white-(black?4:0))+'%';
    b.style.width=(black?8:12.5)+'%';
    if(!black)white++;
    b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);down(i,e.pointerId);};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>up(e.pointerId);
    b.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();down(i,'button'+i);}};
    b.onkeyup=b.onblur=()=>up('button'+i);
    $('keys').append(b);keys.push(b);
  });
  function octave(d){
    if(held.size)return;
    base=Math.max(36,Math.min(84,base+d));
    $('oct').textContent='C'+(base/12-1);
  }
  $('up').onclick=()=>octave(12);$('down').onclick=()=>octave(-12);
  document.onkeydown=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.repeat||e.target.tagName==='SELECT')return;
    const i='awsedftgyhujk'.indexOf(e.key.toLowerCase());
    if(i>=0)down(i,e.code);
  };
  document.onkeyup=e=>up(e.code);
  window.onblur=()=>{if(held.size||strip!==null)reset();};
  const pad=$('pad');
  function flow(e){
    if(e.pointerId!==strip)return;
    const r=pad.getBoundingClientRect();
    s.air(Math.max(1,Math.min(127,Math.round((e.clientX-r.left)*127/r.width))));sync();
  }
  pad.onpointerdown=e=>{
    stopMic();enable();strip=e.pointerId;pad.setPointerCapture(strip);flow(e);
  };
  pad.onpointermove=flow;
  pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{
    if(strip===e.pointerId)reset();
  };
  $('mic').onclick=async()=>{
    if(stream||$('mic').classList.contains('on')){stopMic();say(help);return;}
    stopMic();
    const token=micToken;
    $('mic').classList.add('on');$('mic').textContent='Stop mic';
    if(!await enable()||token!==micToken)return;
    try{
      const input=await navigator.mediaDevices.getUserMedia({audio:{autoGainControl:false,noiseSuppression:false}});
      if(token!==micToken){input.getTracks().forEach(t=>t.stop());return;}
      stream=input;
      input.getTracks()[0].onended=()=>{stopMic();say(help);};
      const analyser=audio.createAnalyser();
      analyser.fftSize=1024;
      audio.createMediaStreamSource(stream).connect(analyser);
      const data=new Float32Array(analyser.fftSize);
      let count=0,floor=0,smooth=0;
      say('Stay quiet for one second to calibrate.');
      s.air(1);s.air(0);sync();
      micTimer=setInterval(()=>{
        analyser.getFloatTimeDomainData(data);
        let sum=0;for(const x of data)sum+=x*x;
        const rms=Math.sqrt(sum/data.length);
        if(count<30){
          floor+=rms/30;
          if(++count===30)say('Exhale near the mic. Keys set pitch.');
          return;
        }
        const target=Math.min(127,Math.max(0,rms-floor*1.6-.002)*$('gain').value*25);
        smooth+=.42*(target-smooth);
        s.air(smooth<2?0:Math.round(smooth));sync();
      },33);
    }catch{if(token===micToken){stopMic();say('Mic unavailable. Try the breath strip.');}}
  };
  $('rec').onclick=async()=>{
    stopMic();if(!await enable())return;
    s.button(13);sync();say(s.status()&1?'Choose scents and play up to eight notes.':help);
  };
  $('play').onclick=async()=>{
    if(!ready&&!await enable())return;
    if(!(s.status()>>2)){say('Tap Record and play some keys first.');return;}
    if(stream)stopMic();
    s.button(12);sync();say(s.status()&2?'Looping. Play a key to take over.':help);
  };
  $('save').onclick=()=>{
    try{localStorage.setItem(saveKey,JSON.stringify([...bank()]));say('Saved on this device.');}
    catch{say('Browser storage is unavailable.');}
  };
}
boot().catch(err=>{console.error(err);say('Engine failed to load. Reopen this page in Chrome.');});

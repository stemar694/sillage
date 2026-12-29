// SPDX-License-Identifier: GPL-3.0-only
// Only amplitude leaves the analyser, and only as a local MIDI CC.
export function breathPanel(el){
  let port=null,stream,context,timer,token=0,last=0;
  const mic=el("mic"),pad=el("pad"),status=el("flow");
  function send(v){
    el("level").value=v;
    if(v===last || !port)return;
    last=v;
    port.send([176,2,v]).catch(()=>{port=null;stop();status.textContent="Reconnect the FM-1.";});
  }
  function stop(){
    ++token;
    if(timer)clearInterval(timer);
    timer=null;
    stream?.getTracks().forEach(t=>t.stop());
    stream=null;
    context?.close().catch(()=>{});
    context=null;
    send(0);
    mic.textContent="Start microphone";
    status.textContent=port?"Ready. Press EDIT on the FM-1 for key breathing.":"Connect an FM-1 running SILLAGE to play.";
  }
  function touch(e){
    if(!port)return;
    const rect=pad.getBoundingClientRect();
    send(Math.max(1,Math.min(127,Math.round(127*(e.clientX-rect.left)/rect.width))));
  }
  pad.onpointerdown=e=>{
    if(!port)return;
    stop();
    pad.setPointerCapture(e.pointerId);
    touch(e);
  };
  pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))touch(e);};
  pad.onlostpointercapture=pad.onpointercancel=pad.onpointerup=()=>send(0);
  pad.onkeydown=e=>{if(e.key===" "||e.key==="Enter"){e.preventDefault();stop();send(96);}};
  pad.onkeyup=()=>send(0);
  mic.onclick=async()=>{
    if(!port)return;
    if(context){stop();return;}
    const id=++token;
    try{
      context=new AudioContext();
      await context.resume();
      if(id!==token)return;
      const input=await navigator.mediaDevices.getUserMedia({audio:{
        autoGainControl:false,noiseSuppression:false,echoCancellation:false
      }});
      if(id!==token){input.getTracks().forEach(t=>t.stop());return;}
      stream=input;
      input.getTracks()[0].onended=stop;
      const analyser=context.createAnalyser();
      analyser.fftSize=1024;
      context.createMediaStreamSource(stream).connect(analyser);
      const data=new Float32Array(analyser.fftSize);
      mic.textContent="Stop microphone";
      status.textContent="Listening locally. Stay quiet for one second.";
      let floor=0,count=0,smooth=0;
      timer=setInterval(()=>{
        analyser.getFloatTimeDomainData(data);
        let sum=0;
        for(const v of data)sum+=v*v;
        const rms=Math.sqrt(sum/data.length);
        if(count<30){
          floor+=rms/30;
          if(++count===30)status.textContent="Listening locally. Exhale near the mic.";
          return;
        }
        const target=Math.min(127,Math.max(0,rms-floor*1.6-.002)*Number(el("gain").value)*25);
        smooth+=.42*(target-smooth);
        send(smooth<2?0:Math.round(smooth));
      },33);
    }catch(error){
      if(id===token){stop();status.textContent="Microphone unavailable. Try the touch strip or allow microphone access.";}
    }
  };
  window.addEventListener("pagehide",stop);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
  return next=>{
    if(port!==next){stop();port=next;}
    pad.disabled=mic.disabled=!port;
    if(port)status.textContent="Connected. Select a pitch on the FM-1 or use C4.";
    else status.textContent="Connect an FM-1 running SILLAGE to play.";
  };
}

// SPDX-License-Identifier: GPL-3.0-only
import {breathPanel} from "./breath";
import {Controller,validate,releases} from "../installer/src/protocol";
import {WebMidi,CoreMidi} from "../installer/src/transport";
import {diagnostics} from "./diagnostics";
import {Power} from "../installer/src/power";

const el=id=>document.getElementById(id);
const say=text=>{el("status").textContent=text;};
const native=window.Capacitor?.isNativePlatform?.() &&
  window.Capacitor.Plugins?.SILLAGEMidi;
const diag=diagnostics(native);
const power=new Power(native,text=>{el("power").textContent=text;});
let target=releases[0],controller,busy=false,writing=false,ready=false;
const syncBreath=breathPanel(el);

function controls() {
  const connected=!!controller?.identity;
  syncBreath(!busy && controller?.identity==="FM-1_996"?controller.port:null);
  el("release").disabled=busy || connected;
  el("connect").disabled=busy || !ready;
  el("connect").textContent=connected?"Disconnect":"Connect FM-1";
  el("install").disabled=busy || !connected;
  el("install").textContent=controller?.identity?.startsWith("ota-")?"Review recovery":"Install SILLAGE";
  el("presets").hidden=!controller?.banks;
  el("backup").disabled=el("restore").disabled=busy;
  el("device").textContent=connected?controller.identity+
      (controller.info?" · version "+controller.info.version:""):"";
}

function stage(name,count) {
  const messages={
    stage:"Preparing update · "+count+" requests",
    loader:"Waiting for the USB loader…",
    write:"Writing firmware · "+count+" requests",
    restart:"Restarting and checking the version…",
    done:"SILLAGE "+target.version+" verified. You can disconnect."
  };
  const steps=el("steps");
  steps.hidden=false;
  Array.from(steps.children).forEach((item,i)=>{
    item.classList.toggle("active",i<=Object.keys(messages).indexOf(name));
  });
  say(messages[name]);
}

function confirmAction(message,label) {
  const dialog=el("review");
  el("question").textContent=message;
  el("approve").textContent=label;
  return new Promise((resolve,reject)=>{
    dialog.returnValue="";
    dialog.onclose=()=>{
      if (dialog.returnValue==="lost") reject(Error("USB connection changed. Reconnect before continuing."));
      else resolve(dialog.returnValue==="yes");
    };
    el("cancel").onclick=()=>dialog.close("no");
    el("approve").onclick=async()=>{
      el("approve").disabled=true;
      try {
        writing=true;
        await power.start();
        if (dialog.open) dialog.close("yes");
      } catch (e) { reject(e); dialog.close(); }
      finally { el("approve").disabled=false; }
    };
    dialog.showModal();
  });
}

window.addEventListener("beforeunload",e=>{
  if (writing) { e.preventDefault(); e.returnValue=""; }
});

async function run(action) {
  if (busy || !ready) return;
  busy=true;
  el("steps").hidden=true;
  controls();
  try { await action(); }
  catch (e) {
    diag.error(e);
    say((writing?"Operation not verified. Keep power connected. ":"")+
      (e.name==="NotAllowedError"?"Allow system exclusive MIDI access and reconnect.":e.message || e.code));
    await controller.disconnect().catch(()=>{});
  } finally {
    if (writing) await power.stop().catch(()=>{});
    writing=busy=false;
    controls();
  }
}

el("connect").onclick=()=>run(async()=>{
  if (controller.identity) {
    await controller.disconnect();
    diag.record("Session closed");
    say("Disconnected.");
    return;
  }
  say("Waiting for MIDI permission and the FM-1…");
  await controller.connect();
  diag.record("Connected · "+controller.identity);
  say(controller.identity.startsWith("ota-")?"Update loader detected. Review before resuming.":
    "Connected. Review your backup options before installing.");
});

el("install").onclick=()=>run(async()=>{
  say("Checking the device and firmware…");
  const result=await controller.install(confirmAction);
  if (!result) say("Cancelled before writing.");
  else if (result==="verified") stage("done");
  else say("Device returned as FM-1_996. Release version could not be verified.");
});

el("backup").onclick=()=>run(async()=>{
  say("Reading preset banks…");
  const bytes=await controller.backup();
  if (native) {
    await native.save({bytes:Array.from(bytes)});
  } else {
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([bytes],{type:"application/octet-stream"}));
    link.download="FM1-presets.hbk";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  say("Preset export prepared. Check that the file was saved.");
});
el("restore").onclick=()=>el("file").click();
el("file").onchange=()=>run(async()=>{
  const file=el("file").files[0];
  el("file").value="";
  if (!file) return;
  if (file.size>102400) throw Error("This preset file is too large.");
  say("Checking preset banks…");
  const ok=await controller.restore(new Uint8Array(await file.arrayBuffer()),confirmAction);
  say(ok?"Preset banks restored and verified.":"Restore cancelled.");
});

async function selectRelease() {
  if (busy || controller?.identity) return;
  busy=true;
  ready=false;
  controls();
  const index=Number(el("release").value || 0);
  target=releases[index];
  el("hash").textContent=target.sha256;
  try {
    if (!native && (!window.isSecureContext || !navigator.requestMIDIAccess))
      throw Error("Web MIDI unavailable. Try desktop Chrome or Edge over HTTPS. On iPhone and iPad a native app is required.");
    if (!window.crypto?.subtle || !el("review").showModal)
      throw Error("This environment lacks firmware verification or confirmation support.");
    const raw=Uint8Array.from(atob(el(index?"firmware-"+index:"firmware").textContent),c=>c.charCodeAt(0));
    await validate(raw,target);
    const midi=native?new CoreMidi(native):new WebMidi(diag);
    controller=new Controller(midi,raw,stage,target);
    controller.onLost=error=>{
      diag.error(error);
      if (busy) {
        if (el("review").open) el("review").close("lost");
        return;
      }
      run(async()=>{ await controller.disconnect(); say(error.message); });
    };
    ready=true;
    say("Package verified · Connect your FM-1.");
    controls();
  } catch (e) { diag.error(e); say("Setup stopped. "+e.message); }
  finally { busy=false; controls(); }
}
el("release").onchange=selectRelease;
selectRelease();

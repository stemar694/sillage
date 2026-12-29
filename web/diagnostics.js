// SPDX-License-Identifier: GPL-3.0-only
// Never send diagnostics off-device. Bound the log and defer layout during OTA.
const hex=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,"0").toUpperCase());
const fields=["secure","api","permission","sysex","inputs","outputs","error"];

export function diagnostics(native) {
  const panel=document.getElementById("diagnostics");
  const field=name=>document.getElementById("diag-"+name);
  const set=(name,value)=>{ field(name).textContent=value; };
  const log=field("log");
  const entries=[];
  let size=0, timer, access, permission, requested=false;
  function paint() {
    timer=null;
    if (!panel.open) return;
    const follow=log.scrollHeight-log.scrollTop-log.clientHeight<48;
    log.textContent=entries.join("\n") || "No events yet.";
    if (follow) log.scrollTop=log.scrollHeight;
  }
  function record(message) {
    const line=new Date().toISOString().slice(11,23)+" "+message;
    entries.push(line);
    size+=line.length;
    while (entries.length>160 || size>65536) size-=entries.shift().length;
    if (panel.open && !timer) timer=setTimeout(paint,200);
  }
  panel.ontoggle=()=>{clearTimeout(timer);paint();};
  field("clear").onclick=()=>{
    size=entries.length=0;
    set("error","None");
    set("feedback","Log cleared.");
    paint();
  };
  field("copy").onclick=async()=>{
    const report=fields.map(k=>k+": "+field(k).textContent).concat(entries).join("\n");
    try {
      await navigator.clipboard.writeText(report);
      set("feedback","Copied to clipboard.");
    } catch (_) {
      log.textContent=report;
      const selection=window.getSelection?.();
      selection?.selectAllChildren(log);
      set("feedback","Clipboard unavailable. Select and copy the text manually.");
    }
  };

  set("secure",window.isSecureContext?"Yes":"No");
  set("api",navigator.requestMIDIAccess?"Available":"Unavailable");
  set("permission",native?"CoreMIDI":navigator.requestMIDIAccess?"Not requested":"Unavailable");
  set("sysex",native?"Native bridge":"Not checked");
  if (!native && navigator.requestMIDIAccess && navigator.permissions?.query) {
    navigator.permissions.query({name:"midi",sysex:true}).then(state=>{
      permission=state;
      if (!requested) set("permission",state.state);
      state.onchange=()=>{
        set("permission",state.state);
        record("Permission "+state.state);
        if (state.state!=="granted") set("sysex","Not granted");
      };
    }).catch(()=>{}); // Some browsers support MIDI but not its permission descriptor.
  }
  function refresh(event) {
    const p=event?.port;
    if (p) record([p.type,p.name||"Unnamed",p.state,p.connection].filter(Boolean).join(" · "));
    for (const key of ["inputs","outputs"]) {
      const names=Array.from(access[key].values())
        .filter(p=>p.state!=="disconnected").map(p=>p.name||"Unnamed");
      set(key,names.join(" · ") || "None detected");
    }
  }
  function error(e) {
    const reason=[e.name,e.message || e.code].filter(Boolean).join(" · ");
    set("error",reason);
    record("ERROR "+reason);
  }
  return {
    error,record,
    requesting() {
      requested=true;
      set("permission","Requesting…");
      record("Request MIDI with SysEx");
    },
    granted(midi) {
      access?.removeEventListener("statechange",refresh);
      access=midi;
      access.addEventListener("statechange",refresh);
      set("permission","Granted");
      set("sysex",midi.sysexEnabled===true?"Enabled":midi.sysexEnabled===false?"Disabled":"Not reported");
      refresh();
      record("Access granted · SysEx "+field("sysex").textContent);
    },
    denied(e) {
      set("permission",e.name==="NotAllowedError"?"Denied":permission?.state || "Request failed");
      set("sysex","Not granted");
      record("Access failed · "+e.name);
    },
    message(direction,data) {
      // The FM-1 updater sends frames below 1 KiB. Limit unrelated large packets.
      const bytes=Array.from(data.subarray(0,1024),b=>hex[b]).join(" ");
      record(direction+" "+bytes+(data.length>1024?" … ("+data.length+" bytes)":""));
    }
  };
}

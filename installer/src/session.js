// SPDX-License-Identifier: GPL-3.0-only
import {LOOKS, NOT_DEVICE} from "../../build/sdk/docs/install/ports.js";
import {assemble} from "./transport";
import {HS_QUERY, parseIdentity} from "./wire";

export const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));

export async function endpoints(midi) {
  const ports=(await midi.enumerate()).filter(p=>p.usb!==false && LOOKS.test(p.name)
    && !NOT_DEVICE.test(p.name) && !/bluetooth|wireless|rtp-midi/i.test(p.name));
  const select=direction=>{
    const found=ports.filter(p=>p.direction===direction);
    if (found.length>1) throw Error("Multiple MIDI devices. Connect only one FM-1.");
    return found[0];
  };
  const input=select("in"), output=select("out");
  return input && output ? {input:input.id,output:output.id} : null;
}

// A session is scoped to one pair of ports. Never reuse across a USB reset.
export class Session {
  constructor(midi,pair) {
    this.midi=midi;
    this.pair=pair;
    this.queue=[];
    this.listeners=new Set();
    this.pending=Promise.resolve();
  }
  async open() {
    await this.midi.open(this.pair.input,this.pair.output,assemble(bytes=>{
      if (this.closed) return;
      if (this.listeners.size && bytes[1]===0x7d) {
        this.listeners.forEach(f=>f({data:bytes}));
      } else if (this.waiter) this.waiter(bytes);
      else if (this.queue.length<64) this.queue.push(bytes);
      else this.fail(Error("MIDI input overflow."));
    }));
    this.off=this.midi.onChange(()=>this.check().catch(e=>this.fail(e)));
  }
  fail(error) {
    if (this.closed || this.error) return;
    this.error=error;
    this.onLost?.(error);
    this.waiter?.(null);
  }
  async check() {
    const pair=await endpoints(this.midi);
    if (!pair || pair.input!==this.pair.input || pair.output!==this.pair.output)
      throw Error("USB connection changed. Reconnect and verify the FM-1.");
    this.guard();
  }
  guard() {
    if (this.error) throw this.error;
    if (this.closed) throw Error("MIDI session closed.");
  }
  async send(data) {
    this.guard();
    await this.midi.send(Uint8Array.from(data));
    this.guard();
  }
  async read(ms) {
    this.guard();
    if (this.queue.length) return this.queue.shift();
    const frame=await new Promise(resolve=>{
      const timer=setTimeout(()=>this.waiter(null),ms);
      this.waiter=data=>{clearTimeout(timer);this.waiter=null;resolve(data);};
    });
    this.guard();
    return frame;
  }
  async identify() {
    await this.check();
    this.queue.length=0;
    for (let attempt=0;attempt<2;attempt++) {
      await this.send(HS_QUERY);
      const end=Date.now()+1000;
      while (Date.now()<end) {
        const bytes=await this.read(end-Date.now());
        if (!bytes) break;
        const id=parseIdentity(bytes);
        if (!id) continue;
        if (!/^FM-1_\d+$/.test(id.text) && id.text!=="ota-FM-1_900")
          throw Error("Unsupported device or loader "+id.text);
        return id.text;
      }
    }
    throw Error("FM-1 did not answer. Check USB and close other MIDI apps.");
  }
  // Adapt the SDK's preset-only event API to this one transport session.
  dockPorts() {
    const input={
      addEventListener:(_,fn)=>this.listeners.add(fn),
      removeEventListener:(_,fn)=>this.listeners.delete(fn)
    };
    const output={send:data=>{
      this.guard();
      this.pending=this.pending.then(()=>this.send(data)).catch(e=>this.fail(e));
    }};
    return [input,output];
  }
  async close() {
    this.closed=true;
    this.off?.();
    this.listeners.clear();
    this.waiter?.(null);
    await this.midi.close();
  }
}

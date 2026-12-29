// SPDX-License-Identifier: GPL-3.0-only
export interface Endpoint { id:string; name:string; direction:"in"|"out"; usb?:boolean }
export interface MidiTransport {
  requestAccess(): Promise<void>;
  enumerate(): Promise<Endpoint[]>;
  open(input:string, output:string, receive:(data:Uint8Array)=>void): Promise<void>;
  send(bytes:Uint8Array): Promise<void>;
  onChange(listener:()=>void): ()=>void;
  close(): Promise<void>;
}

interface MidiObserver {
  requesting(): void;
  granted(access:MIDIAccess): void;
  denied(error:unknown): void;
  message(direction:"IN"|"OUT",data:Uint8Array): void;
}

export class WebMidi implements MidiTransport {
  constructor(private observer?:MidiObserver) {}
  private access?: MIDIAccess;
  private input?: MIDIInput;
  private output?: MIDIOutput;

  async requestAccess() {
    this.observer?.requesting();
    try {
      this.access = await navigator.requestMIDIAccess({sysex:true});
    } catch (error) {
      this.observer?.denied(error);
      throw error;
    }
    this.observer?.granted(this.access);
    if (this.access.sysexEnabled === false) throw Error("Allow MIDI system exclusive access and reconnect.");
  }
  async enumerate() {
    const ports:Endpoint[]=[];
    const collect = (direction:Endpoint["direction"]) => (p:MIDIPort) => {
      if (p.state==="connected") ports.push({direction,id:p.id,name:p.name || ""});
    };
    this.access!.inputs.forEach(collect("in"));
    this.access!.outputs.forEach(collect("out"));
    return ports;
  }
  async open(input:string, output:string, receive:(data:Uint8Array)=>void) {
    const a=this.input=this.access!.inputs.get(input);
    const b=this.output=this.access!.outputs.get(output);
    if (!a || !b) throw Error("MIDI ports disappeared.");
    await a.open();
    await b.open();
    a.onmidimessage=e=>{
      const data=(e as MIDIMessageEvent).data;
      if (!data) return;
      receive(data);
      this.observer?.message("IN",data);
    };
  }
  async send(bytes:Uint8Array) {
    if (this.output?.state!=="connected") throw Error("USB MIDI disconnected.");
    this.output.send(Array.from(bytes));
    this.observer?.message("OUT",bytes);
  }
  onChange(listener:()=>void) {
    const a=this.access!;
    a.addEventListener("statechange",listener);
    return ()=>a.removeEventListener("statechange",listener);
  }
  async close() {
    const {input,output}=this;
    this.input=this.output=undefined;
    if (input) input.onmidimessage=null;
    await Promise.all([input?.close?.(),output?.close?.()].map(p=>p?.catch(()=>{})));
  }
}

// A frame may span several native packets. Real-time status can be interleaved.
export function assemble(deliver:(data:Uint8Array)=>void) {
  let partial:number[]=[];
  return (data:Uint8Array)=>{
    for (const byte of data) {
      if (byte>=0xf8) continue;
      if (byte===0xf0) partial=[byte];
      else if (partial.length && byte===0xf7) {
        partial.push(byte);
        deliver(Uint8Array.from(partial));
        partial=[];
      } else if (byte>=128 || partial.length>=16384) partial=[];
      else if (partial.length) partial.push(byte);
    }
  };
}

interface Subscription {remove():Promise<void>}
export interface NativePlugin {
  list():Promise<{ports:Endpoint[]}>;
  open(opts:{input:string;output:string}):Promise<void>;
  send(opts:{bytes:number[]}):Promise<void>;
  close():Promise<void>;
  awake(opts:{enabled:boolean}):Promise<void>;
  addListener(event:string,callback:(event:{bytes:number[]})=>void):Promise<Subscription>;
}

export class CoreMidi implements MidiTransport {
  private messages?:Subscription;
  private changes?:Subscription;
  private listeners=new Set<()=>void>();
  constructor(private plugin:NativePlugin) {}
  async requestAccess() {
    await this.changes?.remove();
    this.changes=await this.plugin.addListener("ports",()=>this.listeners.forEach(f=>f()));
  }
  async enumerate() { return (await this.plugin.list()).ports.filter(p=>p.usb===true); }
  async open(input:string,output:string,receive:(data:Uint8Array)=>void) {
    this.messages=await this.plugin.addListener("message",e=>receive(Uint8Array.from(e.bytes)));
    await this.plugin.open({input,output});
  }
  send(bytes:Uint8Array) { return this.plugin.send({bytes:Array.from(bytes)}); }
  onChange(listener:()=>void) {
    this.listeners.add(listener);
    return ()=>{ this.listeners.delete(listener); };
  }
  async close() {
    await this.messages?.remove();
    this.messages=undefined;
    await this.plugin.close();
  }
}

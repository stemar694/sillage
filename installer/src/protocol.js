// SPDX-License-Identifier: GPL-3.0-only
// Timing and request semantics adapted from FM1-Dock docs/install/fm1ota.js
// Copyright (C) 2026 Leo Kuroshita (@kurogedelic), Hügelton Instruments
import {Session,endpoints,sleep} from "./session";
import {MAXDATA,UPGRADE,parseRequest,response} from "./wire";
import {Dock,hbkPack,hbkUnpack,BANK_MAX} from "../../build/sdk/docs/dock.js";
import {checkPackage,addonsBelow,packageEnd} from "../../build/sdk/docs/install/fm1install.js";

import releases from "../release.json";
export const release=releases[0];
export {releases};
export const validate=(bytes,target=release)=>checkPackage(bytes,target);
const LOADER="ota-FM-1_900";

export async function transfer(port,image,writing,step) {
  const finish=writing ? 0xf0000000 : 0xe0000000;
  let count=0;
  await port.send(UPGRADE);
  await sleep(2000);
  let deadline=Date.now()+(writing?180000:8000);
  for (;;) {
    if (Date.now()>deadline) throw Error("FM-1 request timed out.");
    const packet=await port.read(1000);
    if (!packet) continue;
    const r=parseRequest(packet);
    if (!r) continue;
    if (r.len>MAXDATA) throw Error("Invalid request size.");
    if (r.addr===0xf2000000) {
      await port.send(response(r.addr,new Uint8Array(r.len)));
      throw Error("Device refused the package. Check for overlapping Dock add-ons.");
    }
    if (r.addr===finish && count>0) {
      await port.send(response(r.addr,[115,117,99,99,101,115,115,0]));
      return;
    }
    if (!r.len || r.addr+r.len>image.length) throw Error("Invalid firmware request.");
    deadline=Date.now()+(writing?180000:8000);
    await sleep(10);
    await port.send(response(r.addr,image.subarray(r.addr,r.addr+r.len),r.fl));
    step(writing?"write":"stage",++count);
  }
}

export class Controller {
  constructor(midi,raw,step,target=release) {
    this.release=target;
    this.midi=midi;
    this.raw=raw;
    this.step=step;
  }
  async disconnect() {
    const port=this.port;
    this.port=null;
    this.identity=null;
    this.info=null;
    this.banks=null;
    if (port) await port.close();
  }
  async attach(pair) {
    if (!pair) throw Error("No FM-1 found. Use a USB data cable and close other MIDI apps.");
    this.port=new Session(this.midi,pair);
    this.port.onLost=this.onLost;
    await this.port.open();
    this.identity=await this.port.identify();
  }
  async inspect() {
    this.info=null;
    this.banks=null;
    if (this.identity===LOADER) return;
    const dock=new Dock(...this.port.dockPorts());
    try {
      this.info=await dock.info();
      if (this.info && this.info.board!=="fm1") throw Error("Unsupported board.");
      if (this.info) this.banks=await dock.banks();
      this.port.guard();
    } finally { dock.close(); }
  }
  async connect() {
    await this.disconnect();
    await this.midi.requestAccess();
    await this.attach(await endpoints(this.midi));
    await this.inspect();
    return this.identity;
  }
  async recheck() {
    if (!this.port || await this.port.identify()!==this.identity) throw Error("Device changed. Connect again.");
  }
  async transition(expected,timeout) {
    await this.disconnect();
    await sleep(3000);
    const end=Date.now()+timeout;
    while (Date.now()<end) {
      const pair=await endpoints(this.midi);
      if (pair) {
        await this.attach(pair);
        if (this.identity===expected) return;
        throw Error("Unexpected device after restart: "+this.identity);
      }
      await sleep(500);
    }
    throw Error("USB device did not return. Check power and the USB connection.");
  }
  async install(ask) {
    const release=this.release;
    const pkg=await validate(this.raw,release);
    await this.recheck();
    const recovery=this.identity===LOADER;
    if (!recovery) {
      await this.inspect();
      const dock=new Dock(...this.port.dockPorts());
      try {
        if (this.info) {
          const modules=await dock.modules();
          const blocked=addonsBelow(modules,packageEnd(pkg.image));
          if (blocked.length) throw Error("Overlapping Dock add-ons: "+blocked.map(m=>m.name).join(", "));
        }
      } finally { dock.close(); }
    }
    const question=recovery ?
      "Only resume if this exact SILLAGE "+release.version+" update was interrupted. The loader cannot identify the original package." :
      "Replace "+this.identity+" with experimental SILLAGE "+release.version+"? Saved sounds may be lost.";
    if (!await ask(question,recovery?"Resume update":"Install firmware")) return false;
    await this.recheck();
    if (!recovery) {
      this.step("stage",0);
      await transfer(this.port,pkg.image,false,this.step);
      this.step("loader");
      await this.transition(LOADER,30000);
    }
    this.step("write",0);
    await transfer(this.port,pkg.image,true,this.step);
    this.step("restart");
    await this.transition(pkg.product,40000);
    await this.inspect();
    if (this.info && this.info.version!==release.version)
      throw Error("Unexpected firmware version: "+this.info.version);
    return this.info ? "verified" : "identity";
  }
  async backup() {
    await this.recheck();
    if (!this.banks) throw Error("Device does not support preset backup.");
    const dock=new Dock(...this.port.dockPorts());
    try {
      const versions=new Map((await dock.modules()).map(m=>[m.name,m.version]));
      const entries=[];
      for (const bank of (await dock.banks()).banks) {
        if (!bank.name || !versions.has(bank.name) || bank.size>BANK_MAX)
          throw Error("Cannot export every bank. Check installed modules.");
        entries.push({...bank,version:versions.get(bank.name),data:await dock.bankRead(bank)});
      }
      if (!entries.length) throw Error("No presets to export.");
      return hbkPack(entries);
    } finally { dock.close(); }
  }
  async restore(bytes,ask) {
    if (!this.banks || bytes.length>102400) throw Error("Unsupported preset restore.");
    const entries=hbkUnpack(bytes);
    const keys=new Set(entries.map(e=>e.name+"/"+e.idx));
    if (!entries.length || entries.length!==keys.size || entries.length>this.banks.slots ||
        bytes.length!==entries.reduce((n,e)=>n+40+e.data.length,16))
      throw Error("Invalid preset bank list.");
    await this.recheck();
    const dock=new Dock(...this.port.dockPorts());
    try {
      const modules=await dock.modules();
      for (const e of entries) {
        if (!modules.some(m=>m.name===e.name && m.version===e.version))
          throw Error("Missing or incompatible module: "+e.name);
      }
      if (!await ask("Overwrite "+entries.length+" matching preset banks for "+
          [...new Set(entries.map(e=>e.name))].join(", ")+"? Other banks stay unchanged.","Restore presets")) return false;
      await this.recheck();
      for (const e of entries) {
        const status=await dock.bankWrite(e.name,e.idx,e.data);
        if (status!=="done") throw Error("Preset write failed: "+status);
        const b=(await dock.banks()).banks.find(b=>b.name===e.name && b.idx===e.idx);
        if (!b || b.size!==e.data.length || !(await dock.bankRead(b)).every((v,i)=>v===e.data[i]))
          throw Error("Preset verification failed.");
      }
      return true;
    } finally { dock.close(); }
  }
}

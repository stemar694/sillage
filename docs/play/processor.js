// SPDX-License-Identifier: GPL-3.0-only
import {instrument} from './engine.js';
class Sillage extends AudioWorkletProcessor {
  constructor(options){
    super();
    const {synth,gesture}=instrument(options.processorOptions.module);
    this.synth=synth;
    this.samples=new Int32Array(synth.memory.buffer,synth.sound(0),512);
    this.port.onmessage=e=>gesture.set(e.data);
    this.frames=0;
  }
  process(inputs,outputs){
    const [left,right]=outputs[0];
    for(let i=0;i<left.length;i+=256){
      const n=Math.min(256,left.length-i);
      this.synth.sound(n);
      for(let j=0;j<n;j++){
        left[i+j]=this.samples[j*2]/32768;
        right[i+j]=this.samples[j*2+1]/32768;
      }
    }
    this.frames+=left.length;
    if(this.frames>=1470){
      this.frames-=1470;
      this.port.postMessage(this.synth.meters());
    }
    return true;
  }
}
registerProcessor("sillage",Sillage);

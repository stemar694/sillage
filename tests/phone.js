// Exercise the actual browser binary without MIDI, USB or audio hardware.
const assert=require("assert"),fs=require("fs"),crypto=require("crypto");
const moduleBytes=fs.readFileSync("docs/play/sillage.wasm");
const compiled=new WebAssembly.Module(moduleBytes);
function create(){
  const s=new WebAssembly.Instance(compiled,{env:{sinf:Math.sin,powf:Math.pow}}).exports;
  s.start();
  return s;
}
const hashes=new Set();
for(let i=0;i<32;i++){
  const ui=create(),audio=create();
  const ctrl=s=>new Uint8Array(s.memory.buffer,s.gesture(),s.bytes());
  ui.change(0,i);
  ui.key(60,110);
  const digest=crypto.createHash('sha256');
  function play(stage){
    ctrl(audio).set(ctrl(ui));
    let peak=0;
    for(let n=0;n<160;n++){
      const buf=new Int32Array(audio.memory.buffer,audio.sound(128),256);
      if(stage!==3)digest.update(buf);
      for(const sample of buf)peak=Math.max(peak,Math.abs(sample));
    }
    assert.strictEqual(audio.meters()>>>16,stage);
    assert(peak>100 && peak<=32767);
  }
  play(1);ui.key(60,0);play(2);
  hashes.add(digest.digest("hex"));
  ui.air(95);play(3);
  const frame=new Uint8Array(ui.memory.buffer,ui.picture(1000,90,3),240*240*2);
  assert(new Set(frame).size>10);
}
assert.strictEqual(hashes.size,32);
console.log("32 distinct scent renders, key inhale, exhale, breath and LCD passed");

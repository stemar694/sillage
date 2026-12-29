const assert=require("assert"),vm=require("vm"),fs=require("fs");
const el={mic:{},pad:{getBoundingClientRect:()=>({left:0,width:127}),setPointerCapture(){}},
  gain:{value:55},level:{},flow:{}};
let frame,hide,stopped=false,level=0;
const document={hidden:true,addEventListener:(_,fn)=>hide=fn};
const ctx={window:{addEventListener(){}},document,
  navigator:{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[{stop(){stopped=true;}}]})}},
  AudioContext:class{
    async resume(){} async close(){}
    createMediaStreamSource(){return {connect(){}}}
    createAnalyser(){return {getFloatTimeDomainData(a){a.fill(level)}}}
  },setInterval:f=>{frame=f;return 1},clearInterval(){frame=null}};
vm.runInNewContext(require("child_process").execFileSync(process.env.ESBUILD||"esbuild",["web/breath.js","--target=es2019"],{encoding:"utf8"}).replace("export function","function"),ctx);
const sync=ctx.breathPanel(id=>el[id]),sent=[];
(async()=>{
  sync(null);assert(el.mic.disabled);
  sync({async send(msg){sent.push(Array.from(msg));}});
  el.pad.onpointerdown({clientX:87});
  el.pad.onpointerup();
  assert.deepStrictEqual(sent,[[176,2,87],[176,2,0]]);
  await el.mic.onclick();
  for(let i=0;i<30;i++)frame();
  level=.2;frame();
  assert(sent[2][2]>0);
  hide();assert(stopped && frame===null && sent[3][2]===0);
  sync(null);assert(el.pad.disabled);
  console.log("Touch, mic calibration, CC2 and page hide passed");
})().catch(err=>{console.error(err);process.exitCode=1;});

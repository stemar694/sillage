// Exercise the actual inline script with the upstream fake MIDI transport.
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const html = fs.readFileSync("docs/index.html","utf8");
const encoded = html.match(/octet-stream">([^<]+)/)[1];
const js = html.split("<script>")[1].split("</script>")[0];
const {FakeFM1,logicalImage}=require("../build/mock.cjs");
const image=logicalImage(new Uint8Array(fs.readFileSync("build/SILLAGE-0.1.0.fwsc")));
async function page(dev,data=encoded,access=true) {
    const el={};
    for (const [,id] of Array.from(html.matchAll(/id="([^"]+)"/g))) el[id]={disabled:true,children:[]};
    Array.from(html.matchAll(/octet-stream">([^<]+)/g)).forEach((m,i)=>{
        if(i) el["firmware-"+i].textContent=m[1];
    });
    el.firmware.textContent=data;
    const crypto={subtle:{digest:async(_,b)=>require("crypto").createHash("sha256").update(b).digest()}};
    const win={addEventListener(){},isSecureContext:true,crypto,approve:false,locks:0};
    el.review.showModal=()=>{el.review.open=true;setTimeout(()=>el[win.approve?"approve":"cancel"].onclick(),0);};
    el.review.close=value=>{el.review.returnValue=value;el.review.open=false;el.review.onclose();};
    const listeners=new Set();
    dev.access.sysexEnabled=true;
    dev.access.addEventListener=(_,fn)=>listeners.add(fn);
    dev.access.removeEventListener=(_,fn)=>listeners.delete(fn);
    win.event=port=>listeners.forEach(fn=>fn({port}));
    vm.runInNewContext(js,{window:win,document:{getElementById:id=>el[id],addEventListener(){},removeEventListener(){}},
        navigator:{clipboard:{writeText:async text=>{win.copied=text;}},
            requestMIDIAccess:access?async opts=>{
              assert(opts.sysex);
              if(access==="deny") throw Object.assign(Error("Permission blocked"),{name:"NotAllowedError"});
              return dev.access;
            }:null,
            wakeLock:{request:async()=>{win.locks++;return {addEventListener(){},release(){win.locks--;}};}}},
        URL,setTimeout,clearTimeout,TextDecoder,TextEncoder,console,Uint8Array,
        atob:s=>Buffer.from(s,"base64").toString("latin1"),crypto});
    await new Promise(resolve=>setTimeout(resolve,30));
    return {...el,win};
}
(async()=>{
    console.log("Testing package");
    const dev=new FakeFM1(image,"FM-1_921","FM-1_996");
    const unsupported=await page(dev,encoded,false);
    assert(unsupported.connect.disabled && /unavailable/.test(unsupported.status.textContent));
    assert.strictEqual(unsupported["diag-api"].textContent,"Unavailable");
    const denied=await page(dev,encoded,"deny");
    await denied.connect.onclick();
    assert(denied.install.disabled && denied["diag-permission"].textContent==="Denied");
    assert(/Permission blocked/.test(denied["diag-error"].textContent));
    const broken=await page(dev,encoded.slice(4));
    assert(broken.connect.disabled && /SHA-256/.test(broken.status.textContent),broken.status.textContent);
    const wrong=await page(new FakeFM1(image,"SMK-37 Pro_921","FM-1_996"));
    await wrong.connect.onclick();
    assert(wrong.install.disabled && /Unsupported/.test(wrong.status.textContent),wrong.status.textContent);
    const p=await page(dev);
    assert(!p.connect.disabled,p.status.textContent);
    await p.connect.onclick();
    assert(!p.install.disabled && !dev.upgrades,p.status.textContent);
    assert.strictEqual(p["diag-secure"].textContent,"Yes");
    assert.strictEqual(p["diag-api"].textContent,"Available");
    assert.strictEqual(p["diag-sysex"].textContent,"Enabled");
    assert.strictEqual(p["diag-permission"].textContent,"Granted");
    assert.strictEqual(p["diag-inputs"].textContent,"Felucca");
    assert.strictEqual(p["diag-outputs"].textContent,"Felucca");
    p.diagnostics.open=true;
    p.diagnostics.ontoggle();
    assert(/IN F0 /.test(p["diag-log"].textContent));
    assert(/OUT F0 00 32 45/.test(p["diag-log"].textContent));
    const extra={name:"USB controller",type:"input",state:"connected"};
    dev.access.inputs.set("external",extra);
    p.win.event(extra);
    assert(/USB controller/.test(p["diag-inputs"].textContent));
    extra.state="disconnected";
    p.win.event(extra);
    assert(!/USB controller/.test(p["diag-inputs"].textContent));
    await p["diag-copy"].onclick();
    assert(/USB controller · connected/.test(p.win.copied) && /USB controller · disconnected/.test(p.win.copied));
    p["diag-clear"].onclick();
    await p["diag-copy"].onclick();
    assert(!/OUT F0/.test(p.win.copied));
    console.log("Permission denial, SysEx, port changes, hex traffic, clear and copy passed");
    await p.install.onclick();
    assert(!dev.upgrades && /Cancelled/.test(p.status.textContent),p.status.textContent);
    console.log("Corruption, wrong device, identification and cancellation passed");
    p.win.approve=true;
    await p.install.onclick();
    assert(!p.win.locks && !dev.bad && dev.served>1000 && /could not be verified/.test(p.status.textContent),p.status.textContent);
    console.log("Simulated install verified:",dev.served,"requests");
})().catch(e=>{console.error(e);process.exitCode=1;});

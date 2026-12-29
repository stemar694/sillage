// Screen locks can be revoked while the page is in the background.
export class Power {
  constructor(native,notice) {
    this.native=native;
    this.notice=notice;
    this.enabled=false;
    this.refresh=()=>{ if (this.enabled) this.acquire(); };
  }
  async acquire() {
    if (this.native) {
      try { await this.native.awake({enabled:true}); return; } catch (_) {}
    }
    if (document.hidden) {
      this.notice("Return to the installer and keep it open.");
      return;
    }
    if (this.lock && !this.lock.released) return;
    try {
      const lock=await navigator.wakeLock.request("screen");
      if (!this.enabled) { await lock.release(); return; }
      this.lock=lock;
      this.notice("");
      lock.addEventListener("release",()=>{
        if (this.enabled) this.notice("Screen lock released. Keep the screen awake.");
      });
    } catch (_) { this.notice("Keep the screen awake manually."); }
  }
  start() {
    this.enabled=true;
    document.addEventListener("visibilitychange",this.refresh);
    return this.acquire();
  }
  async stop() {
    this.enabled=false;
    document.removeEventListener("visibilitychange",this.refresh);
    try {
      if (this.native) await this.native.awake({enabled:false});
      await this.lock?.release();
    } finally { this.lock=null; this.notice(""); }
  }
}

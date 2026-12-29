// SPDX-License-Identifier: GPL-3.0-only
// Instantiate the same C instrument in the UI and the audio thread.
// The UI sends only changes to the firmware's Gesture struct.
export function instrument(module) {
  const synth=new WebAssembly.Instance(module,{env:{powf:Math.pow,sinf:Math.sin}}).exports;
  synth.start();
  return {synth, gesture:new Uint8Array(synth.memory.buffer,synth.gesture(),synth.bytes())};
}

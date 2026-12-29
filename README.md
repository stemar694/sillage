# SILLAGE 0.1.0

[Play SILLAGE in your browser](https://stemar694.github.io/sillage/play/)

No FM-1, USB, MIDI permissions or installation needed. Tap Start sound
and hold a piano key. Lift your finger to exhale. Slide on the breath
strip or use the optional microphone. Headphones are recommended.
Save keeps the patch and eight-step sequence in this browser.

[Open SILLAGE Breath and the FM-1 installer](https://stemar694.github.io/sillage/)

![Scan with your phone to open SILLAGE](SILLAGE.png)

A pixel-art perfume shop for the standalone M-VAVE FM-1. Each of 32 bottles
has a different combination of upper partials, modulation, air noise and
decay. A quiet inhale gathers intensity and a key release disperses a
brighter cloud into a stereo trail. No scent sensor is involved.

## Play

- Browse with PRESETS or SELECT. The display follows the customer across
  four shelves. Play one note at a time. Hold longer for a stronger release.
- Knobs 1 to 4 set breath, wood tone, motion and trail. ALGORITHM controls
  concentration. In ENV use SELECT for rise and knob 2 for decay. In LFO
  turn SELECT for rate. In FX turn SELECT for echo. Press again to exit.
- REC begins a fresh pattern. Choose a bottle and play a key for each
  step. PLAY repeats up to eight notes with automatic breathing. SEQ and
  SELECT adjust speed from 40 to 200 BPM. SAVE stores the patch and pattern.
- A nonzero MIDI CC2 message selects external breathing. The last key
  chooses pitch, default C4. CC2 controls airflow directly. Send zero
  to stop and press EDIT to switch back to virtual breathing.

## Pocket emulator

The browser compiles the original instrument module and its DSP to
WebAssembly with a small host adapter. It emulates SILLAGE controls and
display, not the entire FM-1 CPU or its USB loader. The UI runs the
shop and sequencer. An AudioWorklet renders stereo sound at 44.1 kHz.
The mic is processed locally and only its amplitude drives the synth.
To rebuild run phone/build.sh with Zig 0.13.0 and the pinned SDK.
Run node tests/phone.js to verify the compiled binary. Touch, simulated
mic and playback were tested in Chromium at 390 by 844.

## Android with FM-1 hardware

Use Chrome over HTTPS with a USB data cable and Web MIDI SysEx permission.
After installing, connect the running SILLAGE device and use the touch
strip or tap Start microphone. Allow access and stay quiet for one second.
Use headphones. The microphone measures sound level, including background
noise, and cannot distinguish inhaling from exhaling. Its audio stays
local and the controller sends only CC2. Stop before disconnecting.
The audio preview can be played without an FM-1.

Experimental full firmware replacement. Back up sounds first and have
recovery firmware available. FM-1_996 is a development identity.
The existing loader handles the first flash. The SILLAGE bottle animation
runs during subsequent updates using the SILLAGE loader.

## Inspiration

An independent instrument inspired by perfume counters. The first eleven
presets are interpretations of scents including
[Un Jardin sur le Nil](https://www.douglas.de/de/p/2001005235),
[Chloe](https://www.douglas.de/de/p/2010007429),
[By the Fireplace](https://www.douglas.de/de/p/5010308068) and the
[Douglas women's](https://www.douglas.de/de/c/parfum/bestseller/damenduefte/019901)
and [men's selections](https://www.douglas.de/de/c/parfum/bestseller/herrenduefte/019902).
The other 21 are original accords. No brand affiliation or endorsement.

## Build and verification

GPL-3.0-only. The host, SDK, loader and Web MIDI libraries come from
[FM1-Dock](https://github.com/joakimeriksson/fm1-dock/tree/f3c45e82b2a9b1ee9456b381b9f5246a480d0b5c).
See its LICENSING.md for credits including Joakim Eriksson and Felucca.
The installer, loader scaffolding and bitmap font adapt
[JAEL](https://github.com/stemar694/jael/tree/21de622).

Check out the pinned SDK at build/sdk and place the Jieli toolchain
and AC79 SDK in build/jieli and build/ac79 following its instructions.
Use a C99 compiler, Python 3.9+, Node and esbuild 0.25.0 on Linux.
Run ./test.sh and ./build.sh. For a new release update installer/release.json
with the output hash before running python3 build-web.py. The build revision
can change the firmware bytes. Run python3 tests/page.py, python3 tests/web.py
and node tests/breath.js. Pages serves only docs/index.html.

Host tests exercised all 32 scents, pressure control and pattern playback.
FM-1 emulation produced audio and displayed EXHALE and CC2 FLOW.
Simulated phone and USB tests passed. Physical flash, recovery, microphone
levels, breath controller interoperability and hardware timing are unverified.

Tynu LA Synth %VERSION% (MTynu64 II) - Windows 64-bit
Powered by Tynu - https://tynuengine.com

Install:
  VST3: copy "Tynu LA Synth.vst3" to C:\Program Files\Common Files\VST3
  CLAP: copy "Tynu LA Synth.clap" to C:\Program Files\Common Files\CLAP
Then rescan plugins in your DAW.
  No DAW: run "Tynu LA Synth.exe", the same synth as a program (Windows default audio output, MIDI keyboards).

Version 2 is a new engine, MTynu64 II: 128 programs in the MT-32's own layout and a 47-piece drum kit (the whole
General MIDI drum map). MIDI channel 10 always plays the kit. Projects saved with 1.x will not sound the same.
MIDI program changes: the "MIDI programs" switch reads them as MT-32 program numbers or as General MIDI.
Songs can change the reverb by MT-32 SysEx.
The window: click a program (or use the mouse wheel over the grid); drag knobs (Shift = fine, Ctrl+click = reset);
click the keyboard to play.
Try amber-road.mid (General MIDI: set the switch to GM) and castle-gate-mt32.mid (written for an MT-32).

Source, web demo and C++ core: https://github.com/masterrey/tynu-la-synth
License: Apache-2.0 (see LICENSE). Software that includes this must carry NOTICE ("Powered by Tynu").
Samples: GeneralUser GS by S. Christian Collins, under its own license (see GeneralUser-GS-LICENSE.txt).
No Roland ROM, sample or factory timbre is included. Music you make with it is yours.

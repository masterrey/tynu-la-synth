@echo off
rem SPDX-License-Identifier: Apache-2.0
rem Builds MTynu64 II on Windows with Visual Studio (MSVC), no CMake needed:
rem   build\render-midi.exe and build\dump-voices.exe (the C++ engine, core\),
rem   build\vst3\Tynu LA Synth.vst3, build\clap\Tynu LA Synth.clap and build\standalone\Tynu LA Synth.exe (needs external\DPF: git submodule update --init --recursive),
rem   then checks: C++ and TypeScript render the same (when Node.js 22 is installed), the VST3 factory, both plugins'
rem   sound with a test MIDI song (demo\amber-road.mid), and the window (it opens on screen for about a second).
rem The PCM sample pack (v2\pack\mtynu64-pcm.bin) is built into the plugins and render-midi (build\gen\mtynu64-pcm.inc).
setlocal
cd /d "%~dp0.."
for /f "usebackq delims=" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -property installationPath`) do set VS=%%i
if not defined VS ( echo Visual Studio with C++ was not found. & exit /b 1 )
call "%VS%\VC\Auxiliary\Build\vcvars64.bat" >nul || exit /b 1
if not exist build\gen mkdir build\gen
set CXX=cl /nologo /std:c++17 /O2 /EHsc /W4 /DNDEBUG /Fo:build\
%CXX% /Fe:build\embed-pack.exe tools\embed-pack.cpp || exit /b 1
build\embed-pack.exe v2\pack\mtynu64-pcm.bin build\gen\mtynu64-pcm.inc || exit /b 1
%CXX% /bigobj /Ibuild\gen /Fe:build\render-midi.exe tools\render-midi.cpp || exit /b 1
%CXX% /Fe:build\dump-voices.exe tests\dump-voices.cpp || exit /b 1
rem Parity: the C++ engine against the TypeScript one (v2\src), sample by sample.
build\dump-voices.exe v2\pack\mtynu64-pcm.bin build\voices.f32 || exit /b 1
where node >nul 2>nul && ( node --experimental-strip-types --no-warnings tests\check-voices.ts build\voices.f32 || exit /b 1 ) || echo Node.js not found: the parity check is skipped.
if not exist external\DPF\distrho\DistrhoPluginMain.cpp ( echo external\DPF is missing: run "git submodule update --init --recursive" to build the plugins. & exit /b 0 )
rem The window uses DGL (DPF's widgets) with NanoVG on OpenGL: compiled once, linked into both formats.
set DGLFLAGS=/Iplugin\gl /DNOMINMAX /D_SILENCE_CXX17_C_HEADER_DEPRECATION_WARNING /DDGL_OPENGL /DHAVE_OPENGL /DHAVE_DGL /DDONT_SET_USING_DGL_NAMESPACE /Iexternal\DPF\dgl /Iexternal\DPF\dgl\src /Iexternal\DPF\dgl\src\pugl-upstream\include
set COMMON=cl /nologo /std:c++17 /O2 /EHsc /MT /DNDEBUG /MP /bigobj /Iplugin /Ibuild\gen /Iexternal\DPF\distrho %DGLFLAGS%
if not exist build\obj-dgl mkdir build\obj-dgl
set D=external\DPF\dgl\src
%COMMON% /c /Fo:build\obj-dgl\ %D%\Application.cpp %D%\ApplicationPrivateData.cpp %D%\Color.cpp %D%\EventHandlers.cpp %D%\Geometry.cpp %D%\ImageBase.cpp %D%\ImageBaseWidgets.cpp %D%\Layout.cpp %D%\Resources.cpp %D%\SubWidget.cpp %D%\SubWidgetPrivateData.cpp %D%\TopLevelWidget.cpp %D%\TopLevelWidgetPrivateData.cpp %D%\Widget.cpp %D%\WidgetPrivateData.cpp %D%\Window.cpp %D%\WindowPrivateData.cpp %D%\OpenGL.cpp %D%\OpenGL2.cpp %D%\NanoVG.cpp %D%\pugl.cpp || exit /b 1
set LIBS=build\obj-dgl\*.obj user32.lib shell32.lib ole32.lib gdi32.lib opengl32.lib comdlg32.lib dwmapi.lib uuid.lib
set PLUGIN=%COMMON% /LD
set SOURCES=external\DPF\distrho\DistrhoPluginMain.cpp external\DPF\distrho\DistrhoUIMain.cpp plugin\PluginTynuLaSynth.cpp plugin\UITynuLaSynth.cpp
set VST3=build\vst3\Tynu LA Synth.vst3\Contents\x86_64-win
if not exist "%VST3%" mkdir "%VST3%"
if not exist build\obj-vst3 mkdir build\obj-vst3
%PLUGIN% /DDISTRHO_PLUGIN_TARGET_VST3 /Fo:build\obj-vst3\ /Fe:"%VST3%\Tynu LA Synth.vst3" %SOURCES% /link %LIBS% /IMPLIB:build\obj-vst3\plugin.lib || exit /b 1
if not exist build\clap mkdir build\clap
if not exist build\obj-clap mkdir build\obj-clap
%PLUGIN% /DDISTRHO_PLUGIN_TARGET_CLAP /Fo:build\obj-clap\ /Fe:"build\clap\Tynu LA Synth.clap" %SOURCES% /link %LIBS% /IMPLIB:build\obj-clap\plugin.lib || exit /b 1
rem Standalone app: the same plugin and window as a program, on Windows audio (WASAPI) and MIDI input (WinMM).
rem DPF only enables RtAudio on Windows for MinGW, so MSVC gets the macros it needs here.
if not exist build\standalone mkdir build\standalone
if not exist build\obj-jack mkdir build\obj-jack
%COMMON% /DDISTRHO_PLUGIN_TARGET_JACK /DHAVE_RTAUDIO /D__WINDOWS_WASAPI__ /D__WINDOWS_MM__ /DRTAUDIO_API_TYPE=WINDOWS_WASAPI /DRTMIDI_API_TYPE=WINDOWS_MM /D__PRETTY_FUNCTION__=__FUNCSIG__ /Fo:build\obj-jack\ /Fe:"build\standalone\Tynu LA Synth.exe" %SOURCES% /link /SUBSYSTEM:WINDOWS /ENTRY:mainCRTStartup %LIBS% winmm.lib ksuser.lib mfplat.lib mfuuid.lib wmcodecdspuuid.lib || exit /b 1
echo Built: build\vst3\Tynu LA Synth.vst3, build\clap\Tynu LA Synth.clap and build\standalone\Tynu LA Synth.exe
rem Checks: the VST3 factory lists the instrument; a minimal CLAP host plays several programs, then a whole MIDI song.
%CXX% /Fe:build\vst3-factory.exe tests\vst3-factory.cpp || exit /b 1
%CXX% /Fe:build\clap-host.exe tests\clap-host.cpp || exit /b 1
build\vst3-factory.exe || exit /b 1
build\clap-host.exe "build\clap\Tynu LA Synth.clap" build\clap-check.wav demo\amber-road.mid build\clap-song.wav || exit /b 1
rem The window check opens the plugin window for about a second and clicks it (program, knob, switches).
%CXX% /Fe:build\clap-gui.exe tests\clap-gui.cpp user32.lib gdi32.lib || exit /b 1
build\clap-gui.exe "build\clap\Tynu LA Synth.clap" build\plugin-window.bmp || exit /b 1

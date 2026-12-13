@echo off
rem SPDX-License-Identifier: Apache-2.0
rem Builds on Windows with Visual Studio (MSVC), no CMake needed:
rem   build\render-midi.exe, build\dump-attacks.exe, build\dump-voices.exe
rem   build\vst3\Tynu LA Synth.vst3 and build\clap\Tynu LA Synth.clap (needs external\DPF: git submodule update --init --recursive),
rem   then checks both plugins
setlocal
cd /d "%~dp0.."
for /f "usebackq delims=" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -property installationPath`) do set VS=%%i
if not defined VS ( echo Visual Studio with C++ was not found. & exit /b 1 )
call "%VS%\VC\Auxiliary\Build\vcvars64.bat" >nul || exit /b 1
if not exist build mkdir build
set CXX=cl /nologo /std:c++17 /O2 /EHsc /W4 /DNDEBUG /Fo:build\
%CXX% /Fe:build\render-midi.exe tools\render-midi.cpp || exit /b 1
%CXX% /Fe:build\dump-attacks.exe tests\dump-attacks.cpp || exit /b 1
%CXX% /Fe:build\dump-voices.exe tests\dump-voices.cpp || exit /b 1
if not exist external\DPF\distrho\DistrhoPluginMain.cpp ( echo external\DPF is missing: run "git submodule update --init" to build the plugins. & exit /b 0 )
set PLUGIN=cl /nologo /std:c++17 /O2 /EHsc /MT /DNDEBUG /LD /Iplugin /Iexternal\DPF\distrho /Iexternal\DPF\dgl
set VST3=build\vst3\Tynu LA Synth.vst3\Contents\x86_64-win
if not exist "%VST3%" mkdir "%VST3%"
if not exist build\obj-vst3 mkdir build\obj-vst3
set TARGET=vst3
%PLUGIN% /DDISTRHO_PLUGIN_TARGET_VST3 /Fo:build\obj-vst3\ /Fe:"%VST3%\Tynu LA Synth.vst3" external\DPF\distrho\DistrhoPluginMain.cpp plugin\PluginTynuLaSynth.cpp /link user32.lib shell32.lib ole32.lib /IMPLIB:build\obj-%TARGET%\plugin.lib || exit /b 1
if not exist build\clap mkdir build\clap
if not exist build\obj-clap mkdir build\obj-clap
set TARGET=clap
%PLUGIN% /DDISTRHO_PLUGIN_TARGET_CLAP /Fo:build\obj-clap\ /Fe:"build\clap\Tynu LA Synth.clap" external\DPF\distrho\DistrhoPluginMain.cpp plugin\PluginTynuLaSynth.cpp /link user32.lib shell32.lib ole32.lib /IMPLIB:build\obj-%TARGET%\plugin.lib || exit /b 1
echo Built: build\vst3\Tynu LA Synth.vst3 and build\clap\Tynu LA Synth.clap
rem Checks: the VST3 factory lists the instrument; a minimal CLAP host plays several programs.
%CXX% /Fe:build\vst3-factory.exe tests\vst3-factory.cpp || exit /b 1
%CXX% /Fe:build\clap-host.exe tests\clap-host.cpp || exit /b 1
build\vst3-factory.exe || exit /b 1
build\clap-host.exe "build\clap\Tynu LA Synth.clap" build\clap-check.wav || exit /b 1

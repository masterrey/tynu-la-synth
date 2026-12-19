@echo off
rem SPDX-License-Identifier: Apache-2.0
rem Makes the Windows release zip from what scripts\build-windows.cmd built:
rem   build\tynu-la-synth-<version>-windows-x64.zip, one folder "Tynu LA Synth <version>" with the VST3, the CLAP, the
rem   standalone app, LICENSE, NOTICE, the GeneralUser GS license (the samples inside), README.txt and the demo songs
rem   (amber-road.wav is rendered here by render-midi, on this engine).
rem   scripts\package-windows.cmd 2.0
setlocal
cd /d "%~dp0.."
set VERSION=%~1
if "%VERSION%"=="" set VERSION=2.0
set NAME=Tynu LA Synth %VERSION%
set OUT=build\release\%NAME%
for %%f in ("build\vst3\Tynu LA Synth.vst3\Contents\x86_64-win\Tynu LA Synth.vst3" "build\clap\Tynu LA Synth.clap" "build\standalone\Tynu LA Synth.exe" build\render-midi.exe) do if not exist %%f ( echo Missing %%f: run scripts\build-windows.cmd first. & exit /b 1 )
if exist build\release rmdir /s /q build\release
mkdir "%OUT%" || exit /b 1
xcopy /e /i /q "build\vst3\Tynu LA Synth.vst3" "%OUT%\Tynu LA Synth.vst3" >nul || exit /b 1
copy /y "build\clap\Tynu LA Synth.clap" "%OUT%\" >nul || exit /b 1
copy /y "build\standalone\Tynu LA Synth.exe" "%OUT%\" >nul || exit /b 1
copy /y LICENSE "%OUT%\" >nul || exit /b 1
copy /y NOTICE "%OUT%\" >nul || exit /b 1
copy /y v2\pack\GeneralUser-GS-LICENSE.txt "%OUT%\" >nul || exit /b 1
copy /y demo\amber-road.mid "%OUT%\" >nul || exit /b 1
copy /y demo\songs\castle-gate-mt32.mid "%OUT%\" >nul || exit /b 1
build\render-midi.exe demo\amber-road.mid "%OUT%\amber-road.wav" --gm || exit /b 1
powershell -NoProfile -Command "(Get-Content -Raw scripts\release-readme.txt).Replace('%%VERSION%%', '%VERSION%') | Set-Content -NoNewline -Encoding ascii '%OUT%\README.txt'" || exit /b 1
set ZIP=build\tynu-la-synth-%VERSION%-windows-x64.zip
if exist "%ZIP%" del "%ZIP%"
powershell -NoProfile -Command "Compress-Archive -Path 'build\release\%NAME%' -DestinationPath '%ZIP%'" || exit /b 1
rem The zip must carry the notices: NOTICE ("Powered by Tynu") and the samples' license.
powershell -NoProfile -Command "Add-Type -A System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::OpenRead('%ZIP%'); $n=$z.Entries.Name; $z.Dispose(); foreach($f in 'NOTICE','LICENSE','GeneralUser-GS-LICENSE.txt','README.txt','Tynu LA Synth.clap','Tynu LA Synth.exe'){ if($n -notcontains $f){ Write-Host \"missing $f\"; exit 1 } }" || exit /b 1
echo Packed: %ZIP%

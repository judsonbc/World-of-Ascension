@echo off
rem Makes WorldOfAscension_update.zip from THIS folder WITHOUT any player data, so uploading it can never overwrite accounts / levels / gear.
set /p V=<VERSION
if exist WorldOfAscension_%V%_update.zip del WorldOfAscension_%V%_update.zip
tar -a -c -f WorldOfAscension_%V%_update.zip --exclude=data --exclude=users.json --exclude=users.json.bak --exclude=users.json.tmp --exclude=secret.key --exclude=coupons.json --exclude=friends.json --exclude=clans.json --exclude=whispers.json --exclude=*.zip --exclude=*.exe .
if errorlevel 1 (echo tar failed. Needs Windows 10 or newer. & pause & exit /b 1)
echo Made WorldOfAscension_%V%_update.zip (no player data inside, no exe: run build.bat on the server).
pause

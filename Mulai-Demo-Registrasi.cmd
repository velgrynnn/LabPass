@echo off
setlocal
cd /d "%~dp0"
set "LABPASS_OTP_MODE=demo"
set "LABPASS_DATA_DIR=%~dp0data\registration-demo"
echo DEMO LOKAL: gunakan identitas dummy. OTP tampil di terminal, bukan email.
call Mulai-LabPass.cmd

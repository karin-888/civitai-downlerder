; Windows NSIS: 更新インストール時に実行中プロセスを強制終了する
!macro customInit
  nsExec::ExecToLog 'taskkill /F /IM "Civitai Downloader.exe" /T'
  Sleep 1000
!macroend

# Video Downloader

App desktop (Electron) para macOS que baixa vídeos via `yt-dlp` + `ffmpeg`: Twitch (VODs e clips), YouTube e outros sites que o yt-dlp suporta. Use só para vídeos que você tem direito de salvar.

## Requisitos

```bash
brew install yt-dlp ffmpeg
```

## Rodar

```bash
npm install
npm start
```

## Gerar .app / .dmg

```bash
npm run dist
```

Saída em `dist/` (`.dmg` e `mac-arm64/Video Downloader.app`). Build sem assinatura: no primeiro uso, clique com o botão direito no app > Abrir.

## Usar

1. Cole a URL.
2. Escolha **Melhor vídeo (MP4)** ou **Só áudio (MP3)**.
3. Escolha a pasta de destino (fica salva).
4. **Baixar**. Cada download tem barra de progresso, **Cancelar** e **Abrir pasta** ao terminar.

Erros comuns (URL não suportada, vídeo privado, sem rede, yt-dlp ausente) aparecem em português no item. Se um site parar de funcionar: `brew upgrade yt-dlp`.

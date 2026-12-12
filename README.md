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

1. Cole a URL (ao voltar para a janela, a URL copiada é sugerida; Enter também baixa).
2. Escolha o formato: vídeo (MP4, MKV) ou áudio (MP3, M4A, Opus, FLAC, WAV) e a qualidade máxima.
3. Opcional: **Playlist inteira** (salva numa subpasta com o nome da playlist), **Trecho** (ex.: de `10:00` até `25:00`, bom para VODs longos) e **Cookies** do navegador, para vídeos privados ou de assinantes que você tem acesso.
4. Escolha a pasta de destino (fica salva) e clique em **Baixar**.

Até 2 downloads rodam ao mesmo tempo; os outros esperam na fila. Cada item mostra miniatura, título e progresso, com **Cancelar**, **Abrir pasta** e **Tentar de novo**. O histórico fica salvo entre aberturas, e o macOS avisa quando um download termina.

Fechar a janela só esconde o app: ele continua na barra de menus (clique no ícone para abrir/esconder; botão direito > Sair).

Erros comuns (URL não suportada, vídeo privado, sem rede, yt-dlp ausente) aparecem em português no item. Se um site parar de funcionar, use **Atualizar yt-dlp** no rodapé (roda `brew upgrade yt-dlp`).

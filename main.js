const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, dialog, shell, clipboard } = require('electron')
const { spawn, execFile } = require('child_process')
const { promisify } = require('util')
const path = require('path')

const MAX_SIMULTANEOS = 2
// App aberto pelo Finder nao herda o PATH do shell: inclui o Homebrew
const env = { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH}` }
const queue = []
const running = new Map()
let win, tray

// formato vem como "video:mp4" ou "audio:mp3"
const args = ({ url, folder, format, height, playlist, start, end, cookies }) => {
  const [type, ext] = format.split(':')
  const name = (playlist ? '%(playlist_title|Videos)s/' : '') + '%(title).150B [%(id)s].%(ext)s'
  const a = [
    '--no-quiet', '--newline', playlist ? '--yes-playlist' : '--no-playlist',
    '--progress-template', 'PROG %(progress._percent_str)s|%(info.playlist_index)s|%(info.n_entries)s',
    '--print', 'before_dl:META %(title)s', '--print', 'before_dl:THUMB %(thumbnail)s',
    '--print', 'after_move:FILE %(filepath)s',
    '-o', path.join(folder, name),
  ]
  if (cookies) a.push('--cookies-from-browser', cookies)
  if (start || end) a.push('--download-sections', `*${start || '0'}-${end || 'inf'}`, '--force-keyframes-at-cuts')
  if (type === 'audio') a.push('-x', '--audio-format', ext)
  else {
    const h = height === 'best' ? '' : `[height<=${height}]`
    a.push('-f', `bv*${h}+ba/b${h}/b`, '--merge-output-format', ext)
  }
  return [...a, '--', url]
}

// traduz as falhas mais comuns do yt-dlp
const friendly = (log) => {
  if (/ENOENT/.test(log)) return 'yt-dlp ou ffmpeg nao encontrado. Instale com: brew install yt-dlp ffmpeg'
  if (/Unsupported URL/i.test(log)) return 'URL nao suportada.'
  if (/cookies/i.test(log)) return 'Nao consegui ler os cookies do navegador escolhido. Confira se ele esta instalado e se o app tem acesso.'
  if (/sign in|login|private|members/i.test(log)) return 'Video privado ou exige login. Tente a opcao de cookies do navegador.'
  if (/HTTP Error 404|not found|unavailable/i.test(log)) return 'Video nao encontrado ou indisponivel.'
  if (/Unable to download|getaddrinfo|Connection/i.test(log)) return 'Falha de rede. Confira a conexao.'
  return (log.trim().split('\n').pop() || 'Erro desconhecido.') + ' (se for um site que parou de funcionar, atualize o yt-dlp no rodape)'
}

const send = (id, data) => win.webContents.send('job', { id, ...data })

const pump = () => {
  while (running.size < MAX_SIMULTANEOS && queue.length) run(queue.shift())
}

const run = ({ id, opts }) => {
  const p = spawn('yt-dlp', args(opts), { env })
  const job = { p, title: '', file: null, canceled: false, log: '' }
  running.set(id, job)
  send(id, { status: 'baixando', percent: 0 })

  p.stdout.on('data', (d) => {
    for (const line of d.toString().split('\n')) {
      if (line.startsWith('PROG ')) {
        const [pct, idx, n] = line.slice(5).split('|')
        const percent = parseFloat(pct) || 0
        // playlist: progresso geral = itens prontos + parte do atual
        send(id, { percent: +idx && +n ? (((+idx - 1) + percent / 100) / +n) * 100 : percent })
      } else if (line.startsWith('META ')) { job.title = line.slice(5).trim(); send(id, { title: job.title }) }
      else if (line.startsWith('THUMB ') && line.startsWith('THUMB http')) send(id, { thumb: line.slice(6).trim() })
      else if (line.startsWith('FILE ')) job.file = line.slice(5).trim()
    }
  })
  p.stderr.on('data', (d) => { job.log += d })
  p.on('error', (err) => { job.log += err.code === 'ENOENT' ? 'ENOENT' : err.message })
  p.on('close', (code) => {
    running.delete(id)
    pump()
    if (job.canceled) return send(id, { status: 'cancelado' })
    if (code === 0) {
      send(id, { status: 'concluido', percent: 100, file: job.file })
      notify("Download concluido", job.title || opts.url)
    } else {
      const error = friendly(job.log)
      send(id, { status: 'erro', error })
      notify('Download falhou', error)
    }
  })
}

const notify = (title, body) => {
  const n = new Notification({ title, body })
  n.on('click', showWin)
  n.show()
}

ipcMain.handle('pick-folder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] })
  return r.canceled ? null : r.filePaths[0]
})

ipcMain.handle('clipboard', () => clipboard.readText())

const exec = promisify(execFile)
const version = () => exec('yt-dlp', ['--version'], { env }).then((r) => r.stdout.trim(), () => null)
ipcMain.handle('version', version)
ipcMain.handle('update', async () => {
  try { await exec('brew', ['upgrade', 'yt-dlp'], { env }) } catch (e) { return { error: 'Nao consegui atualizar. Rode no Terminal: brew upgrade yt-dlp' } }
  return { version: await version() }
})

ipcMain.on('start', (_e, { id, ...opts }) => {
  queue.push({ id, opts })
  send(id, { status: 'fila' })
  pump()
})

ipcMain.on('cancel', (_e, id) => {
  const job = running.get(id)
  if (job) { job.canceled = true; job.p.kill('SIGTERM'); return }
  const i = queue.findIndex((q) => q.id === id)
  if (i >= 0) { queue.splice(i, 1); send(id, { status: 'cancelado' }) }
})

ipcMain.on('reveal', (_e, file) => shell.showItemInFolder(file))

const showWin = () => { win.show(); win.focus() }

app.whenReady().then(() => {
  win = new BrowserWindow({ width: 760, height: 720, title: 'Video Downloader', webPreferences: { preload: path.join(__dirname, 'preload.js') } })
  win.loadFile('index.html')

  // fechar a janela so esconde: downloads seguem e o app fica na barra de menus
  win.on('close', (e) => { if (!app.quitting) { e.preventDefault(); win.hide() } })
  win.on('hide', () => app.dock.hide())
  win.on('show', () => app.dock.show())

  tray = new Tray(path.join(__dirname, 'assets', 'trayTemplate.png'))
  tray.setToolTip('Video Downloader')
  tray.on('click', () => (win.isVisible() ? win.hide() : showWin()))
  tray.on('right-click', () => tray.popUpContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir', click: showWin },
    { label: 'Sair', click: () => app.quit() },
  ])))
})

app.on('before-quit', () => { app.quitting = true; running.forEach((j) => j.p.kill()) })

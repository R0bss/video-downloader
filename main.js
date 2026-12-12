const { app, BrowserWindow, Tray, Menu, ipcMain, dialog, shell } = require('electron')
const { spawn } = require('child_process')
const path = require('path')

// App aberto pelo Finder nao herda o PATH do shell: inclui o Homebrew
const env = { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH}` }
const jobs = new Map()
let win, tray

const args = (url, folder, mode) => {
  const base = ['--no-quiet', '--newline', '--no-playlist', '--progress-template', 'PROG %(progress._percent_str)s', '-o', path.join(folder, '%(title).150B [%(id)s].%(ext)s'), '--print', 'after_move:FILE %(filepath)s']
  const quality = mode === 'audio'
    ? ['-x', '--audio-format', 'mp3']
    : ['-f', 'bv*+ba/b', '--merge-output-format', 'mp4']
  return [...base, ...quality, url]
}

// traduz as falhas mais comuns do yt-dlp
const friendly = (log) => {
  if (/ENOENT/.test(log)) return 'yt-dlp ou ffmpeg nao encontrado. Instale com: brew install yt-dlp ffmpeg'
  if (/Unsupported URL/i.test(log)) return 'URL nao suportada.'
  if (/sign in|login|private|members/i.test(log)) return 'Video privado ou exige login.'
  if (/HTTP Error 404|not found|unavailable/i.test(log)) return 'Video nao encontrado ou indisponivel.'
  if (/Unable to download|getaddrinfo|Connection/i.test(log)) return 'Falha de rede. Confira a conexao.'
  return log.trim().split('\n').pop() || 'Erro desconhecido.'
}

ipcMain.handle('pick-folder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] })
  return r.canceled ? null : r.filePaths[0]
})

ipcMain.on('start', (_e, { id, url, folder, mode }) => {
  const send = (data) => win.webContents.send('job', { id, ...data })
  const p = spawn('yt-dlp', args(url, folder, mode), { env })
  const job = { p, file: null, canceled: false, log: '' }
  jobs.set(id, job)
  send({ status: 'baixando', percent: 0 })

  p.stdout.on('data', (d) => {
    for (const line of d.toString().split('\n')) {
      if (line.startsWith('PROG ')) send({ percent: parseFloat(line.slice(5)) || 0 })
      else if (line.startsWith('FILE ')) job.file = line.slice(5).trim()
    }
  })
  p.stderr.on('data', (d) => { job.log += d })
  p.on('error', (err) => { job.log += err.code === 'ENOENT' ? 'ENOENT' : err.message })
  p.on('close', (code) => {
    jobs.delete(id)
    if (job.canceled) return send({ status: 'cancelado' })
    if (code === 0) return send({ status: 'concluido', percent: 100, file: job.file })
    send({ status: 'erro', error: friendly(job.log) })
  })
})

ipcMain.on('cancel', (_e, id) => {
  const job = jobs.get(id)
  if (job) { job.canceled = true; job.p.kill('SIGTERM') }
})

ipcMain.on('reveal', (_e, file) => shell.showItemInFolder(file))

const showWin = () => { win.show(); win.focus() }

app.whenReady().then(() => {
  win = new BrowserWindow({ width: 760, height: 620, title: 'Video Downloader', webPreferences: { preload: path.join(__dirname, 'preload.js') } })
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

app.on('before-quit', () => { app.quitting = true; jobs.forEach((j) => j.p.kill()) })

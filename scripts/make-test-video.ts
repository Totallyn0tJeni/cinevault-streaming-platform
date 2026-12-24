/** Draws the 90 second clip used by the browser tests. Needs Playwright's ffmpeg. */
import { spawn } from 'node:child_process'
import { mkdirSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const SECONDS = 90
const cache =
  process.platform === 'win32'
    ? join(process.env.LOCALAPPDATA ?? '', 'ms-playwright')
    : join(homedir(), process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright')
const folder = readdirSync(cache).find((name) => name.startsWith('ffmpeg-'))
if (!folder) throw new Error('Run "npx playwright install" first.')
const binary = { win32: 'ffmpeg-win64.exe', darwin: 'ffmpeg-mac', linux: 'ffmpeg-linux' }[process.platform as string]
const output = fileURLToPath(new URL('../tests/fixtures/sample.webm', import.meta.url))
mkdirSync(fileURLToPath(new URL('../tests/fixtures', import.meta.url)), { recursive: true })

const ffmpeg = spawn(
  join(cache, folder, binary ?? ''),
  ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '1', '-c:v', 'mjpeg', '-i', 'pipe:0', '-c:v', 'libvpx-vp9', '-g', '1', '-b:v', '60k', output],
  { stdio: ['pipe', 'ignore', 'inherit'] },
)
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
await page.setContent('<body style="margin:0;background:#1d2a3a;color:#fff;font:700 64px sans-serif;display:grid;place-items:center;height:100vh"><p></p>')
for (let second = 0; second < SECONDS; second++) {
  await page.locator('p').evaluate((node, value) => (node.textContent = value), String(second))
  ffmpeg.stdin.write(await page.screenshot({ type: 'jpeg', quality: 60 }))
}
ffmpeg.stdin.end()
await browser.close()
await new Promise((resolve) => ffmpeg.on('close', resolve))
console.log(`Wrote ${output}`)

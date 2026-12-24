/** Runs the app without any credentials, against the local test backend. */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { localEnv } from '../tests/backend/env.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const run = (file: string, args: string[] = []) =>
  spawn(process.execPath, [file, ...args], { cwd: root, stdio: 'inherit', env: { ...process.env, ...localEnv } })

const children = [
  run('tests/backend/server.ts'),
  run('node_modules/vite/bin/vite.js', ['--port', '5173', '--strictPort']),
]
const stop = () => children.forEach((child) => child.kill())
children.forEach((child) => child.on('exit', stop))
process.on('SIGINT', stop)
process.on('SIGTERM', stop)

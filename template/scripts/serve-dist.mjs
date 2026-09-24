#!/usr/bin/env node
// Serve dist/ the way the production host must (S3 + CloudFront):
//   /path and /path/  -> dist/path/index.html   (prerendered page)
//   /file.ext         -> dist/file.ext
//   anything else     -> dist/200.html, status 200 (SPA shell; the client
//                        router and auth middleware take over)
// Usage: node scripts/serve-dist.mjs [dir]   Env: PORT (default 4173), HOST
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'

const root = resolve(process.argv[2] || 'dist')
const port = Number(process.env.PORT || 4173)
const host = process.env.HOST || '127.0.0.1'
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm',
}

const isFile = async p => (await stat(p).catch(() => null))?.isFile() ?? false

async function resolveFile(urlPath) {
  const rel = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '')
  const target = join(root, rel)
  if (!target.startsWith(root)) return null
  if (await isFile(target)) return target
  if (await isFile(join(target, 'index.html'))) return join(target, 'index.html')
  return null
}

try {
  await stat(join(root, '200.html'))
} catch {
  console.error(`serve-dist: ${root}/200.html not found. Run \`nuxt generate\` first.`)
  process.exit(1)
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x')
  const file = (await resolveFile(pathname)) ?? join(root, '200.html')
  res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' })
  res.end(await readFile(file))
}).listen(port, host, () => console.log(`serving ${root} on http://${host}:${port}`))

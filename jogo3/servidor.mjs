// Servidor local simples: só entrega os arquivos do jogo em http://localhost:5174
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT) || 5174;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.zip': 'application/zip',
};

http.createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT) || file.split(sep).some((p) => p.startsWith('.git'))) throw 0;
    if (!(await stat(file)).isFile()) throw 0;
    res.writeHead(200, { 'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end('404');
  }
}).on('error', (e) => {
  console.log(e.code === 'EADDRINUSE' ? `O jogo já está aberto em http://localhost:${PORT}. Pode fechar esta janela.` : 'Não consegui abrir o servidor: ' + e.message);
  process.exitCode = 1;
}).listen(PORT, '127.0.0.1', () => console.log(`Jogo aberto em http://localhost:${PORT}`));

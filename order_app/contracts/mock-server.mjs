/**
 * Zero-dependency local mock of the menu endpoint.
 *
 *   node contracts/mock-server.mjs
 *
 * Serves contracts/menu.sample.json at:
 *   GET http://localhost:8080/api/v1/menu
 *
 * That's exactly the app's default EXPO_PUBLIC_API_BASE_URL, so with this
 * running you don't need to change .env at all. Stop it with Ctrl+C.
 */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const PORT = 8080;
const MENU_PATH = join(dirname(fileURLToPath(import.meta.url)), 'menu.sample.json');

const server = createServer(async (req, res) => {
  // Allow the web build (and anything else) to call it.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.writeHead(204).end();
    return;
  }

  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  console.log(`${req.method} ${url.pathname}`);

  if (req.method === 'GET' && url.pathname === '/api/v1/menu') {
    try {
      const body = await readFile(MENU_PATH, 'utf8');
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(body);
    } catch {
      res.writeHead(500, { 'Content-Type': 'application/json' })
        .end('{"error":"could not read menu.sample.json"}');
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' })
    .end('{"error":"not found"}');
});

server.listen(PORT, () => {
  console.log(`Menu mock → http://localhost:${PORT}/api/v1/menu`);
});

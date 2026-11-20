const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

async function main() {
  const root = path.resolve(__dirname, '../..');
  const data = process.env.YELLO_DEMO_DIRECTORY || path.join(os.homedir(), '.yello-sales-demo');
  const db = path.join(data, 'prospects.sqlite');
  const key = path.join(data, 'publishable.txt');
  if (![db, key].every(file => fs.existsSync(file))) {
    throw new Error('Copy prospects.sqlite and publishable.txt from the Windows demo ZIP into ' + data);
  }
  const hostname = '127.0.0.1';
  const port = 4173;
  const origin = 'http://' + hostname + ':' + port;
  Object.assign(process.env, {
    NODE_ENV: 'production', NEXT_PUBLIC_YELLO_LEAD_PILOT: '1', NEXT_TELEMETRY_DISABLED: '1',
    YELLO_LOCAL_DEMO_DB: db, YELLO_PILOT_APP_ORIGIN: origin,
    YELLO_PILOT_SUPABASE_URL: 'https://bbkgwqoigmznxirztkii.supabase.co',
    YELLO_PILOT_PUBLISHABLE_KEY: fs.readFileSync(key, 'utf8').trim()
  });
  const build = spawnSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build'], {
    cwd: root, stdio: 'inherit'
  });
  if (build.error) throw build.error;
  if (build.status !== 0) throw new Error('Demo build failed.');
  const app = require('next')({ dir: root, dev: false, hostname, port });
  await app.prepare();
  const handle = app.getRequestHandler();
  const routes = new Set(['/lead-management', '/rep-leads', '/api/lead-pilot/edit', '/api/lead-pilot/session']);
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, origin).pathname;
    if (pathname === '/') return res.writeHead(302, { Location: '/lead-management' }).end();
    if (!routes.has(pathname) && !pathname.startsWith('/_next/static/')) return res.writeHead(404).end();
    return handle(req, res);
  });
  server.once('error', error => { console.error(error.message); process.exit(1); });
  server.listen(port, hostname, () => {
    const url = origin + '/lead-management';
    console.log('Sales CRM is ready at ' + url);
    if (process.platform === 'win32') {
      const browser = spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' });
      browser.on('error', () => console.log('Open the address above in your browser.'));
      browser.unref();
    }
  });
}
main().catch(error => { console.error(error.message); process.exit(1); });

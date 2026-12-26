import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const config = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));

test('Vercel project is configured as static Other output, not a Node server bundle', () => {
  assert.equal(config.framework, null);
  assert.equal(config.buildCommand, null);
  assert.equal(config.outputDirectory, 'public');
  assert.equal(config.cleanUrls, true);
  assert.ok(existsSync(join(root, 'public', 'index.html')));
});

test('homepage, public pages, product details and asset paths have explicit mappings', () => {
  for (const [src, dest] of [
    ['^/$', '/index.html'],
    ['^/(products|account|staff|portal|admin|privacy|terms|disclaimer)/?$', '/$1.html'],
    ['^/product/[a-z0-9-]+/?$', '/product.html'],
    ['^/assets/(.*)$', '/assets/$1']
  ]) assert.ok(config.routes.some(route => route.src === src && route.dest === dest), `${src} maps to ${dest}`);
});

test('API and uploaded-media origins are secret-protected proxy routes', () => {
  for (const [pattern, destination] of [
    ['^/api/(.*)$', '${BACKEND_ORIGIN}/api/$1'],
    ['^/media/(.*)$', '${BACKEND_ORIGIN}/media/$1']
  ]) {
    const route = config.routes.find(item => item.src === pattern);
    assert.ok(route, `${pattern} route exists`);
    assert.equal(route.dest, destination);
    assert.ok(route.env.includes('BACKEND_ORIGIN'));
    const transform = route.transforms.find(item => item.target?.key === 'x-akenmed-origin-secret');
    assert.ok(transform, `${pattern} adds the origin secret header`);
    assert.equal(transform.args, '$ORIGIN_SECRET');
    assert.ok(transform.env.includes('ORIGIN_SECRET'));
  }
});

test('dynamic product detail route and browser security headers are configured', () => {
  assert.ok(config.routes.some(item => item.src === '^/product/[a-z0-9-]+/?$' && item.dest === '/product.html'));
  const headers = config.headers.find(item => item.source === '/(.*)')?.headers || [];
  const find = key => headers.find(item => item.key.toLowerCase() === key.toLowerCase())?.value;
  assert.equal(find('X-Frame-Options'), 'DENY');
  assert.equal(find('X-Content-Type-Options'), 'nosniff');
  assert.match(find('Content-Security-Policy'), /frame-ancestors 'none'/);
  assert.match(find('Content-Security-Policy'), /connect-src 'self'/);
});

test('Vercel deployment excludes the persistent backend and private operations files', () => {
  const ignore = readFileSync(join(root, '.vercelignore'), 'utf8');
  for (const item of ['backend/', 'docs/', 'scripts/', 'test/']) assert.ok(ignore.includes(item), `${item} is excluded from the Vercel upload`);
});

test('public catalogue defaults to Medicines and displays the seeded product category', () => {
  const html = readFileSync(join(root, 'public', 'products.html'), 'utf8');
  const script = readFileSync(join(root, 'public', 'assets', 'products.js'), 'utf8');
  const adminHtml = readFileSync(join(root, 'public', 'admin.html'), 'utf8');
  const adminScript = readFileSync(join(root, 'public', 'assets', 'admin.js'), 'utf8');
  const database = readFileSync(join(root, 'backend', 'src', 'db.js'), 'utf8');
  assert.match(html, /<h2>Medicines<\/h2>/);
  assert.match(html, /<option value="Medicines" selected>Medicines<\/option>/);
  assert.match(script, /category\.value='Medicines'/);
  assert.match(adminHtml, /placeholder="Medicines"/);
  assert.match(adminScript, /p\?\.category\|\|'Medicines'/);
  assert.match(database, /initial_medicines_catalog_v1/);
  for (const slug of ['asure-d3','hemeken-xt','esoken-40','esoken-d']) assert.ok(database.includes(`'${slug}'`));
});

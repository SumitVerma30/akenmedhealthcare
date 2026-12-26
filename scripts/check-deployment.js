import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const config = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
const requiredFiles = [
  'public/index.html', 'public/products.html', 'public/account.html',
  'public/staff.html', 'public/portal.html', 'public/admin.html',
  'public/product.html', 'public/assets/site.css', 'public/assets/admin.js',
  'public/assets/products/asure-d3.png', 'public/assets/products/hemeken-xt.png',
  'public/assets/products/esoken-40.png', 'public/assets/products/esoken-d.png',
  'backend/server.js', 'backend/compose.yaml', 'backend/Dockerfile',
  'backend/src/db.js', 'backend/src/security.js', 'backend/.env.example'
];
const missing = requiredFiles.filter(file => !existsSync(join(root, file)));
const vercelIgnore = readFileSync(join(root, '.vercelignore'), 'utf8');
for (const entry of ['backend/', 'docs/', 'scripts/', 'test/']) {
  if (!vercelIgnore.includes(entry)) throw new Error(`Vercel upload must exclude ${entry}`);
}
if (missing.length) throw new Error(`Missing required deployment files: ${missing.join(', ')}`);
if (config.outputDirectory !== 'public' || config.framework !== null || config.buildCommand !== null) {
  throw new Error('Vercel must use the static Other framework configuration and publish public/.');
}
const requiredRoutes = [
  ['^/$', '/index.html'],
  ['^/(products|account|staff|portal|admin|privacy|terms|disclaimer)/?$', '/$1.html'],
  ['^/product/[a-z0-9-]+/?$', '/product.html'],
  ['^/assets/(.*)$', '/assets/$1']
];
for (const [src, dest] of requiredRoutes) {
  if (!config.routes.some(r => r.src === src && r.dest === dest)) {
    throw new Error(`Required static route is missing: ${src} -> ${dest}`);
  }
}
if (!Array.isArray(config.routes) || !config.routes.some(r => r.src === '^/api/(.*)$' && r.dest === '${BACKEND_ORIGIN}/api/$1')) {
  throw new Error('The /api proxy route is missing or incorrect.');
}
if (!config.routes.some(r => r.src === '^/media/(.*)$' && r.dest === '${BACKEND_ORIGIN}/media/$1')) {
  throw new Error('The /media proxy route is missing or incorrect.');
}
for (const route of config.routes.filter(r => r.src === '^/api/(.*)$' || r.src === '^/media/(.*)$')) {
  const secretTransform = route.transforms?.find(t => t.target?.key === 'x-akenmed-origin-secret');
  if (secretTransform?.args !== '$ORIGIN_SECRET' || !secretTransform.env?.includes('ORIGIN_SECRET')) {
    throw new Error(`Origin secret transform missing for ${route.src}`);
  }
}
console.log(`Deployment structure check passed (${requiredFiles.length} required files checked).`);

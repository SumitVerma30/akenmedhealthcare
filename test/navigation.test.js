import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../', import.meta.url).pathname;
const read = (name) => readFileSync(join(root, 'public', name), 'utf8');

for (const page of ['index.html', 'products.html', 'product.html', 'privacy.html', 'terms.html', 'disclaimer.html']) {
  test(`${page} shows Admin login and groups customer/staff sign-in under Make an enquiry`, () => {
    const html = read(page);
    assert.match(html, /class="admin-login-link" href="\/admin"/);
    assert.match(html, /class="[^"]*enquiry-toggle[^"]*"[^>]*>Make an enquiry/);
    assert.match(html, /class="enquiry-menu"[^>]*hidden/);
    assert.match(html, /href="\/account">Customer login<\/a>/);
    assert.match(html, /href="\/staff">Staff login<\/a>/);
    assert.doesNotMatch(html, /topline[\s\S]{0,400}href="\/staff">Staff access/);
    assert.doesNotMatch(html, /topline[\s\S]{0,400}href="\/account">Customer account/);
  });
}

test('Vercel admin route points to the admin login/workspace page', () => {
  const config = readFileSync(join(root, 'vercel.json'), 'utf8');
  assert.match(config, /admin/);
  assert.match(config, /\$1\.html/);
});

test('Node backend static copy stays in sync with Vercel public navigation files', () => {
  for (const name of ['index.html','products.html','product.html','privacy.html','terms.html','disclaimer.html','assets/site.js','assets/site.css']) {
    assert.equal(readFileSync(join(root,'public',name),'utf8'), readFileSync(join(root,'backend','public',name),'utf8'), `${name} should be mirrored`);
  }
});

#!/usr/bin/env node
/* Standalone Netlify admin build with a same-origin copy of site pages for preview. */
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {buildMediaLibrary} = require('./media-library.cjs');

const adminRoot = __dirname;
const siteRoot = path.resolve(adminRoot, '..');
const dist = path.join(adminRoot, 'dist');
const siteOutput = path.join(siteRoot, '_site');
fs.rmSync(dist, {recursive: true, force: true});
execFileSync(process.execPath, ['scripts/build-site.cjs'], {cwd: siteRoot, stdio: 'inherit'});
fs.cpSync(siteOutput, dist, {recursive: true});
fs.cpSync(path.join(adminRoot, 'admin'), path.join(dist, 'admin'), {recursive: true});
fs.writeFileSync(path.join(dist, 'admin', 'media-library.json'), JSON.stringify(buildMediaLibrary(siteOutput)));
// Blank page the editor Previews write into (src/preview.js PREVIEW_HOST). It
// sits outside /admin/ so it gets the website's own security headers, not the
// admin's stricter ones, and a preview looks exactly like the published page.
// Its own extra policy (enforced on top of the website's) blocks Google and
// Meta scripts and connections, so a preview never records a visit or an ad
// event, even when cookies were accepted on the admin. Momence stays allowed.
const previewPolicy = "script-src 'self' 'unsafe-inline' https://momence.com https://*.momence.com; " +
  "connect-src 'self' https://api.momence.com https://momence.com https://*.momence.com wss://momence.com wss://*.momence.com https://feeds.behold.so";
fs.writeFileSync(path.join(dist, 'preview-frame.html'), `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${previewPolicy}"><meta name="robots" content="noindex"><title>Preview</title>\n`);

const redirectsPath = path.join(dist, '_redirects');
const siteRedirects = fs.readFileSync(redirectsPath, 'utf8');
const retiredAdminRules = '/admin  /404.html  404!\n/admin/*  /404.html  404!\n';
if (!siteRedirects.startsWith(retiredAdminRules)) throw new Error('Expected public-site admin block is missing');
// The admin serves the retreat layout page its preview borrows; the public
// site answers 404 for it.
const layoutRules = /^\/retreat-layout(?:\.html)?  \/404\.html  404!\n/gm;
if ((siteRedirects.match(layoutRules) || []).length !== 2) throw new Error('Expected retreat layout rules are missing');
fs.writeFileSync(redirectsPath,
  '/  /admin/  302!\n' + siteRedirects.slice(retiredAdminRules.length).replace(layoutRules, ''));

const headersPath = path.join(dist, '_headers');
fs.writeFileSync(headersPath,
  '/*\n  X-Robots-Tag: noindex, nofollow\n\n' + fs.readFileSync(headersPath, 'utf8'));

execFileSync(path.join(adminRoot, 'node_modules', '.bin', 'esbuild'), [
  'src/admin-app.js', '--bundle', '--format=iife', '--platform=browser',
  '--target=es2022', '--minify', '--outfile=dist/admin/app.js',
], {cwd: adminRoot, stdio: 'inherit'});

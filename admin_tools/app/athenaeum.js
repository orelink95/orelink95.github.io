/* =====================================================================
   ATHENAEUM DASHBOARD, AS AN APP ON YOUR PC
   ---------------------------------------------------------------------
   node admin_tools/app/athenaeum.js       opens the dashboard in its own
                                           Vivaldi window
     --shortcut                            puts a shortcut on the desktop
     --browser "C:\…\some-browser.exe"     another Chromium browser
     --port 4747                           if another program uses the port
     --no-open                             serves only (tests)

   No packages. It serves this folder to this PC only (127.0.0.1), saves
   what the dashboard saves, and publishes with the Git of this PC when
   Publish is pressed. It never force-pushes, never discards a change, and
   holds no password: Git asks its own credential manager.
   It stops by itself once the dashboard's window is closed.
   ===================================================================== */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, spawnSync, execFile } = require('child_process');

const ROOT = fs.realpathSync(path.resolve(__dirname, '..', '..'));
const WIN = process.platform === 'win32';
const arg = name => { const i = process.argv.indexOf(name); return i < 0 ? null : process.argv[i + 1]; };
const flag = name => process.argv.includes(name);
const PORT = Number(arg('--port')) || 4747;
const HOST = `127.0.0.1:${PORT}`;
const PAGE = `http://${HOST}/admin_tools/dashboard.html?app`;

/* ---------- messages: the console is minimised, so errors get a box ---------- */
function powershell(script, env) {
    return spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script], { env: { ...process.env, ...env }, encoding: 'utf8', windowsHide: true });
}
function fatal(msg) {
    console.error(msg);
    if (WIN && !flag('--no-open')) powershell("Add-Type -AssemblyName PresentationFramework; [void][System.Windows.MessageBox]::Show($env:ATH_MSG, 'Athenaeum Dashboard')", { ATH_MSG: msg });
    process.exit(1);
}

/* ---------- desktop shortcut ---------- */
function makeShortcut() {
    if (!WIN) fatal('The shortcut is for Windows. Elsewhere, run: node admin_tools/app/athenaeum.js');
    const extra = ['--browser', '--port'].filter(arg).map(n => ` ${n} "${arg(n)}"`).join('');
    const r = powershell(`$ErrorActionPreference = 'Stop'
        $file = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Athenaeum Dashboard.lnk'
        $s = (New-Object -ComObject WScript.Shell).CreateShortcut($file)
        $s.TargetPath = $env:ATH_NODE; $s.Arguments = $env:ATH_ARGS; $s.WorkingDirectory = $env:ATH_ROOT
        $s.IconLocation = $env:ATH_ICON; $s.WindowStyle = 7; $s.Save()`, {
        ATH_NODE: process.execPath, ATH_ARGS: `"${__filename}"${extra}`, ATH_ROOT: ROOT, ATH_ICON: path.join(__dirname, 'athenaeum.ico'),
    });
    if (r.status !== 0) { console.error(`The shortcut could not be made.\n${r.stderr || r.error || ''}`); process.exit(1); }
    console.log('Done: "Athenaeum Dashboard" is on your desktop.');
}

/* ---------- the window ---------- */
function findBrowser() {
    if (arg('--browser')) return fs.existsSync(arg('--browser')) ? arg('--browser') : null;
    const e = process.env;
    const places = WIN
        ? [e.LOCALAPPDATA, e.ProgramFiles, e['ProgramFiles(x86)']].filter(Boolean).map(d => path.join(d, 'Vivaldi', 'Application', 'vivaldi.exe'))
        : ['/Applications/Vivaldi.app/Contents/MacOS/Vivaldi', '/usr/bin/vivaldi', '/usr/bin/vivaldi-stable'];
    if (WIN) for (const hive of ['HKCU', 'HKLM']) {   // installed somewhere else: ask Windows
        const r = spawnSync('reg', ['query', `${hive}\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\vivaldi.exe`, '/ve'], { encoding: 'utf8', windowsHide: true });
        const m = /REG_SZ\s+(.+\.exe)/i.exec(r.stdout || '');
        if (m) places.push(m[1].trim());
    }
    return places.find(p => fs.existsSync(p)) || null;
}
function openWindow(done) {
    const exe = findBrowser();
    if (!exe) fatal('Vivaldi was not found on this PC.\n\nStart the app with --browser "C:\\path\\to\\vivaldi.exe" (see admin_tools\\app\\README.md).');
    // A profile of its own: with your everyday one, Vivaldi can lose its own interface when
    // an app window is opened first (forum.vivaldi.net/topic/5584).
    const profile = path.join(WIN && process.env.LOCALAPPDATA ? process.env.LOCALAPPDATA : os.homedir(), WIN ? 'Athenaeum Dashboard' : '.athenaeum-dashboard');
    const child = spawn(exe, [`--app=${PAGE}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check'], { detached: true, stdio: 'ignore' });
    child.on('error', e => fatal(`The browser could not be started.\n\n${exe}\n${e.message}`));
    child.on('spawn', () => { child.unref(); if (done) done(); });
}

/* ---------- Git ---------- */
// The files only your PC may hold, whatever .gitignore says
function privateFiles() {
    const out = new Set(['data/private.json', 'data/folios.json']);
    try { for (const t of Object.values(require('../../tools/lib/core.js').loadCore().schema.types)) if (t.dmOnly) out.add(t.file); } catch (e) { /* the two above */ }
    return { has: f => out.has(f) || f.startsWith('data/backups/') };
}
let gitExe = null;
function findGit() {
    const e = process.env;
    const places = ['git', ...(WIN ? [e.ProgramFiles && path.join(e.ProgramFiles, 'Git', 'cmd', 'git.exe'), e.LOCALAPPDATA && path.join(e.LOCALAPPDATA, 'Programs', 'Git', 'cmd', 'git.exe')].filter(Boolean) : [])];
    return places.find(p => spawnSync(p, ['--version'], { windowsHide: true }).status === 0) || null;
}
class Stop extends Error { constructor(title, message, detail) { super(message); this.title = title; this.detail = detail || ''; } }
// → {code, out, err}. On Windows line endings are handled as GitHub Desktop does, so that
// a file is never "changed" by its line endings alone.
function gitRaw(args, input) {
    if (!gitExe) gitExe = findGit();
    if (!gitExe) throw new Stop('Git was not found', 'Install Git for Windows (git-scm.com), then start the app again.');
    return new Promise(resolve => {
        const p = execFile(gitExe, [...(WIN ? ['-c', 'core.autocrlf=true', '-c', 'core.safecrlf=false'] : []), ...args], {
            cwd: ROOT, windowsHide: true, maxBuffer: 64 << 20, timeout: 5 * 60 * 1000,
            env: { ...process.env, LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0', GIT_LITERAL_PATHSPECS: '1' },
        }, (e, out, err) => resolve({ code: e ? (typeof e.code === 'number' ? e.code : -1) : 0, out, err: err || (e && e.killed ? 'No answer after 5 minutes.' : '') }));
        p.stdin.on('error', () => { /* git ended before reading it all */ });
        p.stdin.end(input || '');
    });
}
async function git(args, input) {
    const r = await gitRaw(args, input);
    if (r.code !== 0) throw new Stop('Git stopped', `“git ${args[0]}” failed. Nothing was lost.`, r.err || r.out);
    return r.out;
}
const zlist = s => s.split('\0').filter(Boolean);

async function status() {
    const top = await gitRaw(['rev-parse', '--show-prefix']);
    if (top.code !== 0 || top.out.trim()) throw new Stop('Not the Git folder', `${ROOT} is not the folder GitHub Desktop works in. Unzip the files into that one and make the shortcut again.`, top.err);
    const out = await git(['--no-optional-locks', 'status', '--porcelain=v2', '--branch', '--untracked-files=all', '--no-renames', '-z']);
    const s = { branch: null, upstream: null, ahead: 0, behind: 0, files: [], commits: [], conflict: false };
    const secret = privateFiles();
    for (const l of zlist(out)) {
        if (l.startsWith('# branch.head ')) s.branch = l.slice(14) === '(detached)' ? null : l.slice(14);
        else if (l.startsWith('# branch.upstream ')) s.upstream = l.slice(18);
        else if (l.startsWith('# branch.ab ')) { const m = /\+(\d+) -(\d+)/.exec(l); s.ahead = +m[1]; s.behind = +m[2]; }
        else if (l.startsWith('u ')) s.conflict = true;
        else if (l.startsWith('? ') || l.startsWith('1 ')) {
            const file = l[0] === '?' ? l.slice(2) : l.split(' ').slice(8).join(' ');
            if (secret.has(file)) continue;
            const kind = !fs.existsSync(path.join(ROOT, file)) ? 'deleted' : l[0] === '?' || l[2] === 'A' ? 'added' : 'changed';
            s.files.push({ path: file, kind });
        }
    }
    for (const f of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply']) {
        if (fs.existsSync(path.resolve(ROOT, (await git(['rev-parse', '--git-path', f])).trim()))) s.conflict = true;
    }
    if (s.ahead) s.commits = (await git(['log', '--format=%s', '--max-count=20', '@{upstream}..HEAD'])).trim().split('\n');
    return s;
}

function netProblem(what, r) {
    const t = r.err || r.out;
    if (/Authentication failed|could not read Username|terminal prompts disabled|Permission.*denied|error: 40[13]|Repository not found|canceled|cancelled/i.test(t))
        return ['GitHub did not accept the sign-in', 'Press Publish again and sign in, in the window Git opens, with the account that owns the site.', t];
    if (/Could not resolve host|unable to access|timed out|Connection|No answer/i.test(t)) return ['GitHub can’t be reached', 'Check the internet connection, then press Publish again.', t];
    return [`“git ${what}” failed`, 'GitHub Desktop may say more about it.', t];
}
const goodJSON = t => { if (!t.trim()) return true; try { JSON.parse(t.replace(/^\uFEFF/, '')); return true; } catch (e) { return false; } };

async function publish({ paths, message, unsaved }) {
    const kept = 'What you publish is kept as a commit on this PC and nothing is lost. ';
    let st = await status();
    if (st.conflict) throw new Stop('Git is in the middle of something', 'A merge or a conflict is not finished in this folder. Finish it in GitHub Desktop, then publish. Nothing was changed.');
    if (!st.branch || !st.upstream) throw new Stop('No branch to publish to', 'The folder is not on a branch linked to GitHub. Pick “main” in GitHub Desktop, then publish. Nothing was changed.');
    if (!Array.isArray(paths) || paths.some(p => !st.files.some(f => f.path === p))) throw new Stop('The files changed meanwhile', 'The list is no longer right. Close it and press Publish again. Nothing was changed.');
    if (!paths.length && !st.ahead) throw new Stop('Nothing to publish', 'No file is ticked.');
    for (const p of paths) {
        const full = path.join(ROOT, p);
        if (/^data\/.*\.json$/.test(p) && fs.existsSync(full) && !goodJSON(fs.readFileSync(full, 'utf8'))) throw new Stop('A data file is broken', `${p} is not valid JSON and would break the site. Nothing was published.`);
    }
    if (paths.length) for (const k of ['user.name', 'user.email']) {
        if ((await gitRaw(['config', k])).code !== 0) throw new Stop('Git does not know your name', 'In GitHub Desktop, open File › Options › Git, fill in the name and email, and save. Then publish. Nothing was changed.');
    }

    // 1. What GitHub has now
    const remote = (await git(['config', `branch.${st.branch}.remote`])).trim();
    const target = (await git(['config', `branch.${st.branch}.merge`])).trim();
    const f = await gitRaw(['fetch', remote]);
    if (f.code !== 0) { const [t, m, d] = netProblem('fetch', f); throw new Stop(t, `${m} Nothing was changed.`, d); }
    st = await status();
    if (st.behind && unsaved) throw new Stop('GitHub has newer changes', 'They have to be brought in first, and you have unsaved edits here. Save or revert them, then publish. Nothing was changed.');

    // 2. The ticked files, and only them, in one commit
    if (paths.length) {
        const list = paths.join('\0');
        const from = ['--pathspec-from-file=-', '--pathspec-file-nul'];
        await git(['add', '-A', ...from], list);
        await git(['commit', '--only', '-m', String(message || '').trim() || 'Update the site', ...from], list);
    }

    // 3. GitHub's newer changes, tried out before any file is touched
    let merged = [];
    if (st.behind) {
        const before = (await git(['rev-parse', 'HEAD'])).trim();
        const tryout = await gitRaw(['merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', 'HEAD', '@{upstream}']);
        const [tree, ...names] = zlist(tryout.out);
        const inDesktop = 'Nothing was sent. In GitHub Desktop, press Pull origin: it shows both versions and lets you choose.';
        if (tryout.code === 1) throw new Stop('The same lines changed on GitHub', `${kept}${inDesktop}`, names.join('\n'));
        if (tryout.code !== 0) throw new Stop('GitHub has newer changes', `${kept}They could not be combined here. ${inDesktop}`, tryout.err);
        merged = zlist(await git(['diff', '--name-only', '--no-renames', '-z', 'HEAD', tree]));
        for (const p of merged.filter(x => /^data\/.*\.json$/.test(x))) {
            const r = await gitRaw(['show', `${tree}:${p}`]);
            if (r.code === 0 && !goodJSON(r.out)) throw new Stop('The two versions don’t fit together', `${kept}Nothing was sent: combined with GitHub’s version, ${p} would be broken. Ask Claude to combine them.`, p);
        }
        const m = await gitRaw(['merge', '--no-edit', '@{upstream}']);
        if (m.code !== 0) {
            if ((await gitRaw(['rev-parse', '-q', '--verify', 'MERGE_HEAD'])).code === 0) await gitRaw(['merge', '--abort']);
            throw new Stop('GitHub’s newer changes can’t be brought in', `${kept}Nothing was sent. They touch files you also changed here but did not tick: tick them too and publish again.`, m.err || m.out);
        }
        if ((await git(['rev-parse', 'HEAD'])).trim() === before) merged = [];
    }

    // 4. Send. Never with force: if GitHub moved on meanwhile, it refuses.
    const fail = (title, text, detail) => { const e = new Stop(title, text, detail); e.merged = merged; return e; };
    const secret = privateFiles();
    const leak = zlist(await git(['log', '--name-only', '--format=', '-z', '@{upstream}..HEAD'])).map(x => x.trim()).filter(x => secret.has(x));
    if (leak.length) throw fail('DM-only file in a commit', 'A commit waiting on this PC holds a file that must stay private. Nothing was sent. Undo that commit in GitHub Desktop (History), then publish.', leak.join('\n'));
    const p = await gitRaw(['push', remote, `HEAD:${target}`]);
    if (p.code !== 0) {
        if (/\[rejected\]|non-fast-forward|fetch first/.test(p.err)) throw fail('GitHub changed meanwhile', `${kept}Press Publish again to send it.`, p.err);
        const [t, m, d] = netProblem('push', p);
        throw fail(t, `${kept}${m}`, d);
    }
    return { ok: true, branch: st.branch, merged, count: paths.length };
}

/* ---------- the server ---------- */
const MIME = {
    html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', md: 'text/plain', txt: 'text/plain', svg: 'image/svg+xml',
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', ico: 'image/x-icon',
    woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', mp3: 'audio/mpeg', mp4: 'video/mp4', pdf: 'application/pdf',
};
// The only files the dashboard writes or deletes
const WRITABLE = /^(data\/(backups\/)?[\w-]+\.json|images\/atlas_icons\/[\w-]+\.svg|images\/(?:bookcovers|handouts)\/[\w-]+\.(webp|png))$/;
let busy = false;        // a publish is running
let windows = 0, idle = null;

// Absolute path of a file of the site, or null: outside it, or hidden (.git…)
function inSite(rel) {
    if (/[\\:\0]/.test(rel) || rel.split('/').some(p => p.startsWith('.'))) return null;
    const full = path.join(ROOT, rel);
    try { const real = fs.realpathSync(full); return real === ROOT || real.startsWith(ROOT + path.sep) ? full : null; }
    catch (e) { return full; }   // not there: a 404, or a new file
}
const body = req => new Promise((resolve, reject) => {
    const parts = []; let size = 0;
    req.on('data', d => { size += d.length; if (size > 100 << 20) { reject(new Error('Too large')); req.destroy(); } else parts.push(d); });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
});
function writeWhole(full, data) {   // all or nothing, so that a crash never leaves half a file
    fs.mkdirSync(path.dirname(full), { recursive: true });
    const tmp = path.join(path.dirname(full), `.${path.basename(full)}.tmp`);
    try { fs.writeFileSync(tmp, data); fs.renameSync(tmp, full); }
    catch (e) { fs.rmSync(tmp, { force: true }); fs.writeFileSync(full, data); }   // held open by another program (Windows)
}
// Where a picked picture sits in the site: same name, same bytes
function locate(name, bytes, dir = '') {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
        if (e.name.startsWith('.') || e.name === 'node_modules') continue;
        const rel = dir ? `${dir}/${e.name}` : e.name;
        if (e.isDirectory()) { const r = locate(name, bytes, rel); if (r) return r; }
        else if (e.name === name && fs.statSync(path.join(ROOT, rel)).size === bytes.length && fs.readFileSync(path.join(ROOT, rel)).equals(bytes)) return rel;
    }
    return null;
}

async function api(req, res, url) {
    const send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    const route = `${req.method} ${url.pathname.slice(5)}`;
    if (route === 'GET ping') return send(200, { app: 'athenaeum', root: ROOT });
    if (route === 'GET alive') {   // held open by the dashboard: tells when its window is closed
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.write(': hello\n\n');
        windows++; clearTimeout(idle);
        res.on('close', () => { windows--; stopWhenIdle(); });
        return;
    }
    // Another site can't send this header here: the browser would ask first, and gets no yes.
    if (req.headers['x-athenaeum'] !== '1') return send(403, { title: 'Refused', message: 'Not from the dashboard.' });
    if (route === 'PUT file' || route === 'DELETE file') {
        const rel = url.searchParams.get('path') || '', full = WRITABLE.test(rel) && inSite(rel);
        if (!full) return send(403, { message: `The dashboard may not write ${rel}` });
        const data = await body(req);
        if (busy) return send(409, { message: 'A publish is running. Save again once it is done.' });
        if (req.method === 'PUT') writeWhole(full, data); else fs.rmSync(full, { force: true });
        return send(200, {});
    }
    if (route === 'GET list') {
        const full = inSite(url.searchParams.get('dir') || '');
        if (!full || !fs.existsSync(full)) return send(404, { message: 'No such folder' });
        return send(200, fs.readdirSync(full, { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name).sort());
    }
    if (route === 'POST locate') return send(200, { path: locate(url.searchParams.get('name'), await body(req)) });
    if (route === 'GET status') return send(200, await status());
    if (route === 'POST publish') {
        const o = JSON.parse(await body(req));
        if (busy) return send(409, { title: 'Already publishing', message: 'Wait for the other one to end.' });
        busy = true;
        try { return send(200, await publish(o)); } finally { busy = false; stopWhenIdle(); }
    }
    send(404, { message: 'Unknown' });
}
function stopWhenIdle() {
    clearTimeout(idle);
    if (!windows && !busy) idle = setTimeout(() => { if (!windows && !busy) process.exit(0); }, Number(arg('--idle')) || 15000);
}

const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const deny = (code, t) => { res.writeHead(code, { 'Content-Type': 'text/plain' }); res.end(t); };
    // Only pages of this server: no other site, and no other name pointing here
    const from = req.headers['sec-fetch-site'];
    if (req.headers.host !== HOST || (req.headers.origin && req.headers.origin !== `http://${HOST}`) || (from && from !== 'same-origin' && from !== 'none')) return deny(403, 'Refused');
    try {
        const url = new URL(req.url, `http://${HOST}`);
        if (url.pathname.startsWith('/api/')) return await api(req, res, url);
        if (req.method !== 'GET' && req.method !== 'HEAD') return deny(405, 'Refused');
        let full = inSite(decodeURIComponent(url.pathname).replace(/^\/+/, ''));
        if (full && fs.existsSync(full) && fs.statSync(full).isDirectory()) full = path.join(full, 'index.html');
        if (!full || !fs.existsSync(full)) return deny(404, 'Not found');
        const type = MIME[path.extname(full).slice(1).toLowerCase()] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': type + (/^text|json|svg/.test(type) ? '; charset=utf-8' : ''), 'Content-Length': fs.statSync(full).size });
        if (req.method === 'HEAD') return res.end();
        fs.createReadStream(full).on('error', () => res.destroy()).pipe(res);
    } catch (e) {
        if (res.headersSent) return res.destroy();
        res.writeHead(e instanceof Stop ? 409 : 500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ title: e.title || 'Something went wrong', message: e.message, detail: e.detail || '', merged: e.merged || [] }));
    }
});
server.on('error', e => {
    if (e.code !== 'EADDRINUSE') fatal(e.message);
    // Already running for this folder: just open its window again
    http.get(`http://${HOST}/api/ping`, { timeout: 3000 }, r => {
        let t = ''; r.on('data', d => { t += d; });
        r.on('end', () => {
            let o = {}; try { o = JSON.parse(t); } catch (x) { /* another program */ }
            if (o.app === 'athenaeum' && o.root === ROOT && !flag('--no-open')) return openWindow(() => process.exit(0));
            fatal(o.app === 'athenaeum' ? `The app is already open for another folder:\n${o.root}` : `Another program uses port ${PORT}. Start the app with --port and another number.`);
        });
    }).on('error', () => fatal(`Another program uses port ${PORT}. Start the app with --port and another number.`)).on('timeout', function () { this.destroy(); });
});

if (flag('--shortcut')) makeShortcut();
else server.listen(PORT, '127.0.0.1', () => {
    process.title = 'Athenaeum Dashboard';
    console.log(`Athenaeum Dashboard\n${ROOT}\n${PAGE}\n\nThis window closes by itself after the dashboard's.`);
    if (!flag('--no-open')) openWindow();
});

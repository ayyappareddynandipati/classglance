// Turns test-results/results.json and test-results/qa-data/*.jsonl into markdown tables.
// Usage: node tests/e2e/make-report.mjs > test-results/auto-tables.md
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const results = JSON.parse(readFileSync(path.join(root, 'test-results/results.json'), 'utf8'));
const jsonl = (k) => {
    const f = path.join(root, 'test-results/qa-data', `${k}.jsonl`);
    // A retried test records its facts twice: keep each distinct line once.
    const lines = existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').filter(Boolean) : [];
    return [...new Set(lines)].map((l) => JSON.parse(l));
};
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ').replace(/\x1b\[[0-9;]*m/g, '');
const rel = (p) => (p ? path.relative(root, p).replace(/\\/g, '/') : '');

// ---- flatten tests -------------------------------------------------------
const rows = [];
const walk = (suite, trail) => {
    for (const s of suite.suites || []) walk(s, [...trail, s.title]);
    for (const spec of suite.specs || []) {
        for (const t of spec.tests) {
            const file = path.basename(spec.file || trail[0] || '');
            const describe = trail.slice(1).join(' › ');
            const last = t.results[t.results.length - 1] || {};
            const first = t.results[0] || {};
            const err = (t.results.find((r) => r.error)?.error?.message || '').replace(/\x1b\[[0-9;]*m/g, '');
            const shot = t.results.flatMap((r) => r.attachments || []).find((a) => a.name === 'screenshot')?.path;
            rows.push({
                file,
                describe,
                title: spec.title,
                browser: t.projectName,
                status: t.status, // expected | unexpected | flaky | skipped
                err: err.split('\n').filter(Boolean).slice(0, 2).join(' — ').slice(0, 220),
                shot: rel(shot),
                ms: last.duration ?? first.duration,
            });
        }
    }
};
walk(results, []);

const category = (r) => {
    if (r.file.startsWith('inventory')) return 'Discovery';
    if (r.browser !== 'chromium') return 'Cross-browser';
    if (r.file.startsWith('responsive')) return 'Responsiveness';
    if (r.file.startsWith('quality')) {
        if (r.describe.startsWith('Accessibility')) return 'Accessibility';
        if (r.describe.startsWith('Performance')) return 'Performance';
        if (r.describe.startsWith('SEO')) return 'SEO';
        if (r.describe.startsWith('Security')) return 'Security';
    }
    return 'Functional';
};
const severity = (r, cat) => {
    if (r.status === 'expected' || r.status === 'skipped') return '—';
    if (r.status === 'flaky') return 'Low';
    return { Security: 'High', Functional: 'High', 'Cross-browser': 'High', Accessibility: 'Medium', Responsiveness: 'Medium', Performance: 'Low', SEO: 'Low' }[cat] || 'Medium';
};
const icon = (s) => ({ expected: '✅', unexpected: '❌', flaky: '⚠️', skipped: '⏭️' })[s] || s;
const viewport = (title) => title.match(/@ ([\w ()]+?):/)?.[1] || (title.match(/@ (\d+)/)?.[1] ?? '1280×720');
const out = [];

// ---- Table 1 -------------------------------------------------------------
const cats = ['Functional', 'Cross-browser', 'Responsiveness', 'Accessibility', 'Performance', 'SEO', 'Security', 'Discovery'];
out.push('**Table 1: Summary**\n', '| Category | Total | Passed | Failed | Flaky | Skipped | Pass % |', '|---|---|---|---|---|---|---|');
let T = { t: 0, p: 0, f: 0, k: 0, s: 0 };
for (const c of cats) {
    const rs = rows.filter((r) => category(r) === c);
    if (!rs.length) continue;
    const p = rs.filter((r) => r.status === 'expected').length;
    const f = rs.filter((r) => r.status === 'unexpected').length;
    const k = rs.filter((r) => r.status === 'flaky').length;
    const s = rs.filter((r) => r.status === 'skipped').length;
    T = { t: T.t + rs.length, p: T.p + p, f: T.f + f, k: T.k + k, s: T.s + s };
    out.push(`| ${c} | ${rs.length} | ${p} | ${f} | ${k} | ${s} | ${Math.round((100 * p) / (rs.length - s || 1))}% |`);
}
out.push(`| **Total** | **${T.t}** | **${T.p}** | **${T.f}** | **${T.k}** | **${T.s}** | **${Math.round((100 * T.p) / (T.t - T.s || 1))}%** |`, '');

// ---- Table 2 -------------------------------------------------------------
const resp = jsonl('responsive');
const shotFor = (r) => {
    if (r.shot) return r.shot;
    const m = r.title.match(/^(.*) @ ([^:]+):/);
    if (!m) return '';
    return resp.find((x) => x.page === m[1] && x.viewport === m[2])?.screenshot || '';
};
out.push('**Table 2: Detailed results**\n', '| # | Category | Page/Feature | Test Case | Browser | Viewport | Expected | Actual | Status | Severity | Screenshot |', '|---|---|---|---|---|---|---|---|---|---|---|');
rows.filter((r) => category(r) !== 'Discovery').forEach((r, i) => {
    const c = category(r);
    const feature = r.describe || r.title.split(':')[0].split(' @ ')[0];
    const expected = r.title.replace(/^@core /, '');
    const actual = r.status === 'expected' ? 'As expected' : r.status === 'flaky' ? `Failed once, passed on retry: ${r.err}` : r.err || r.status;
    out.push(`| ${i + 1} | ${c} | ${esc(feature)} | ${esc(r.title.replace(/^@core /, ''))} | ${r.browser} | ${esc(viewport(r.title))} | ${esc(expected)} | ${esc(actual)} | ${icon(r.status)} | ${severity(r, c)} | ${esc(shotFor(r))} |`);
});
out.push('');

// ---- Table 3 -------------------------------------------------------------
const pages = [...new Set(resp.map((r) => r.page))];
const sizes = ['320', '390', '428', '768', '1366', '1920'];
out.push('**Table 3: Responsiveness matrix**\n', '| Page | 320 | 390 | 428 | 768 | 1366 | 1920 | Issues |', '|---|---|---|---|---|---|---|---|');
for (const p of pages) {
    const cells = sizes.map((s) => {
        const r = resp.find((x) => x.page === p && x.viewport === s);
        if (!r) return '—';
        if (r.scrollWidth > r.innerWidth) return '❌';
        return r.smallTargets.length || r.smallText.length ? '⚠️' : '✅';
    });
    const issues = [];
    for (const r of resp.filter((x) => x.page === p)) {
        if (r.scrollWidth > r.innerWidth) issues.push(`${r.viewport}: sideways scroll (${r.scrollWidth}px > ${r.innerWidth}px; ${r.overflowing.slice(0, 2).join(', ')})`);
    }
    const small = resp.filter((x) => x.page === p && x.smallTargets.length);
    if (small.length) issues.push(`tap targets < 44px on mobile (e.g. ${[...new Set(small.flatMap((x) => x.smallTargets))].slice(0, 3).join(', ')})`);
    const text = resp.filter((x) => x.page === p && x.smallText.length);
    if (text.length) issues.push(`text < 12px (e.g. ${[...new Set(text.flatMap((x) => x.smallText))].slice(0, 2).join(', ')})`);
    const land = resp.filter((x) => x.page === p && /landscape/.test(x.viewport) && x.scrollWidth > x.innerWidth);
    if (land.length) issues.push(`landscape sideways scroll at ${land.map((x) => x.viewport).join(', ')}`);
    out.push(`| ${p} | ${cells.join(' | ')} | ${esc(issues.join('; ') || 'None')} |`);
}
out.push('');

// ---- Table 5 -------------------------------------------------------------
out.push('**Table 5: Performance**\n', '| Page | Load Time | FCP | LCP | Size | Requests | Status |', '|---|---|---|---|---|---|---|');
const ms = (v) => (v == null ? 'n/a' : `${(v / 1000).toFixed(2)} s`);
for (const p of jsonl('perf')) {
    out.push(`| ${p.page} | ${ms(p.loadMs)} | ${ms(p.fcp)} | ${ms(p.lcp)} | ${(p.bytes / 1024).toFixed(0)} KB | ${p.requests} | ${p.flags.length ? '❌ ' + esc(p.flags.join('; ')) : '✅'} |`);
}
out.push('');

// ---- Table 6 -------------------------------------------------------------
out.push('**Table 6: Accessibility**\n', '| Page | Rule | Impact | Elements | How to Fix |', '|---|---|---|---|---|');
const order = { critical: 0, serious: 1, moderate: 2, minor: 3 };
for (const a of jsonl('a11y').sort((x, y) => order[x.impact] - order[y.impact] || x.page.localeCompare(y.page))) {
    out.push(`| ${a.page} | ${a.rule} | ${a.impact} | ${a.count} (e.g. \`${esc(a.elements).slice(0, 120)}\`) | ${esc(a.help)} |`);
}
for (const f of jsonl('a11y-facts')) {
    if (f.h1 !== 1) out.push(`| ${f.page} | one-h1 (manual check) | moderate | ${f.h1} h1 elements | Give each page exactly one <h1> |`);
    if (f.imgsNoAlt) out.push(`| ${f.page} | img-alt (manual check) | serious | ${f.imgsNoAlt} images | Add alt text |`);
    if (f.unlabeledInputs) out.push(`| ${f.page} | input-label (manual check) | serious | ${f.unlabeledInputs} inputs | Add a <label> or aria-label |`);
}
for (const k of jsonl('keyboard')) {
    if (k.noVisibleFocus.length) out.push(`| ${k.page} | focus-visible (keyboard check) | serious | ${esc(k.noVisibleFocus.join(', '))} | Add a visible :focus-visible outline |`);
}
out.push('');

// ---- Table 7 -------------------------------------------------------------
out.push('**Table 7: Console and network errors**\n', '| Page | Type | Message | Browser |', '|---|---|---|---|');
const seen = new Set();
for (const c of jsonl('console')) {
    const key = `${c.page}|${c.type}|${c.message}|${c.browser}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(`| ${c.page} | ${c.type} | ${esc(c.message).slice(0, 200)} | ${c.browser} |`);
}
if (!seen.size) out.push('| — | — | No console errors, page errors or failed requests captured | all |');
out.push('');

// ---- extra facts for the write-up ---------------------------------------
out.push('<!-- SEO -->');
for (const s of jsonl('seo')) out.push(`<!-- ${JSON.stringify(s)} -->`);
for (const s of jsonl('security')) out.push(`<!-- SECURITY ${JSON.stringify(s)} -->`);
for (const s of jsonl('responsive-menu')) out.push(`<!-- MENU ${JSON.stringify(s)} -->`);
console.log(out.join('\n'));

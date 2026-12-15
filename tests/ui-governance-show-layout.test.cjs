const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { compile } = require('@tailwindcss/node');
const { Scanner } = require('@tailwindcss/oxide');
const { chromium } = require('../crawler/node_modules/playwright');

test('governance show page exposes view state, headings, disclosures and chart data', async () => {
    const root = path.resolve(__dirname, '..');
    const scanner = new Scanner({ sources: [] });
    const candidates = scanner.scanFiles(['pages/governance/show.tsx', 'components/ui/button.tsx'].map((file) => ({
        content: fs.readFileSync(path.join(root, 'resources', 'js', file), 'utf8'),
        extension: 'tsx',
    })));
    const tailwind = await compile('@import "tailwindcss" source(none);', { base: root, onDependency() {} });
    const css = tailwind.build(candidates);
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Governance from './resources/js/pages/governance/show';
                const report = {
                    id: 9, report_scope: 'property', period_from: '2026-01-01', period_to: '2026-03-31',
                    status: 'completed', is_scheduled: false, generated_at: '2026-04-01', error_message: null,
                    executive_narrative: 'Risk is falling.',
                    summary_cards: [{ title: 'Open issues', value: 12, delta: -3, trend: 'down', unit: null }],
                    risk_trend: [
                        { date: '2026-01-01', risk_score: 70, open_issues: 20 },
                        { date: '2026-03-31', risk_score: 55, open_issues: 12 },
                    ],
                    severity_breakdown: { critical: { open: 2, resolved: 3, ignored: 0 } },
                    remediation_progress: { critical: { total: 5, resolved: 3, rate: 60 } },
                    compliance_status: { wcag_a: { pass: 10, fail: 2, partial: 1 } },
                    legal_risk_rating: 'medium',
                    legal_precedents: [{ case_name: 'Doe v. Shop', year: 2024, outcome: 'settled', relevance: 'Similar issues.' }],
                    recommendations: [{
                        priority: 'high', title: 'Fix form labels', rationale: 'Blocks checkout.', category: 'Forms',
                        action: 'Add labels.', due_by_quarter: 'Q2 2026',
                        source_refs: [{ type: 'content_audit', id: 4, label: 'Checkout audit', url: '/audits/4' }],
                    }],
                    property: { id: 1, name: 'Shop', base_url: 'https://shop.test' }, agency: null,
                };
                window.deleted = [];
                createRoot(document.getElementById('root')).render(
                    <Governance report={report} canManageShareLinks={false} canCreateShareLink={false}
                        shareLinks={[]} shareUrl={null} defaultExpiryDate="2027-01-08" />,
                );
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [{
            name: 'mock-shell',
            setup(build) {
                build.onResolve({ filter: /^(@inertiajs\/react|@\/layouts\/app-layout|react-chartjs-2)$/ }, (args) => ({ path: args.path, namespace: 'test' }));
                build.onLoad({ filter: /.*/, namespace: 'test' }, (args) => ({
                    resolveDir: root,
                    loader: 'jsx',
                    contents: args.path.includes('app-layout')
                        ? "import React from 'react'; export default function Layout({children}) { return <main>{children}</main>; }"
                        : args.path === 'react-chartjs-2'
                          ? "import React from 'react'; export const Line = ({ data, options, ...props }) => <canvas {...props} />;"
                          : "import React from 'react'; export const Head = () => null; export const Link = ({children, ...props}) => <a {...props}>{children}</a>; export const router = { reload() {}, delete(url) { window.deleted.push(url); } }; export const useForm = (data) => ({ data, errors: {}, processing: false, post() {}, setData() {} });",
                }));
            },
        }],
        alias: { '@': path.join(root, 'resources', 'js') },
        bundle: true,
        write: false,
        format: 'iife',
    });
    const server = http.createServer((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(`<html lang="en"><head><title>Governance show test</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text}</script></body></html>`);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));

        await page.goto(`http://127.0.0.1:${server.address().port}`);
        await page.getByRole('heading', { level: 1, name: /Governance Report/ }).waitFor();

        const views = page.getByRole('group', { name: 'Report view' });
        assert.equal(await views.getByRole('button', { name: 'summary' }).getAttribute('aria-pressed'), 'true');
        assert.equal(await views.getByRole('button', { name: 'details' }).getAttribute('aria-pressed'), 'false');

        const headingLevels = async () => page.evaluate(() => [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => Number(h.tagName[1])));
        const assertNoSkippedLevels = (levels) => levels.forEach((level, i) => assert.ok(i === 0 || level <= levels[i - 1] + 1, `heading skip in ${levels}`));
        assertNoSkippedLevels(await headingLevels());
        assert.equal(await page.getByRole('heading', { level: 2, name: 'Legal Risk' }).count(), 1);
        assert.equal(await page.getByRole('heading', { level: 2, name: 'Observed WCAG criteria with issues' }).count(), 1);
        assert.equal(await page.getByText('2 criteria with recorded issues').count(), 1);
        assert.equal(await page.getByText('pass rate', { exact: true }).count(), 0);
        assert.equal(await page.getByText('Historical summary cards were generated by AI and may not be verified.').count(), 1);
        assert.equal(await page.getByText('-3 vs previous').count(), 0);

        const chart = page.getByRole('img', { name: /Risk score trend line chart: 70 .* to 55/ });
        assert.equal(await chart.count(), 1);
        const table = page.getByRole('table', { name: 'Risk score trend data' });
        assert.equal(await table.getByRole('row').count(), 3);
        assert.equal(await table.getByRole('cell', { name: '12', exact: true }).count(), 1);

        page.once('dialog', (dialog) => dialog.accept());
        await page.getByRole('button', { name: 'Delete' }).click();
        assert.deepEqual(await page.evaluate(() => window.deleted), ['/governance/9']);

        await views.getByRole('button', { name: 'details' }).click();
        assertNoSkippedLevels(await headingLevels());
        assert.equal(await page.getByRole('heading', { level: 2, name: 'Recommendations' }).count(), 1);
        const toggle = page.getByRole('button', { name: /Fix form labels/ });
        assert.equal(await page.getByRole('heading', { level: 3, name: /Fix form labels/ }).count(), 1);
        assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
        const panel = page.locator(`#${await toggle.getAttribute('aria-controls')}`);
        assert.equal(await panel.isVisible(), false);
        await toggle.focus();
        await page.keyboard.press('Enter');
        assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
        assert.equal(await panel.isVisible(), true);
        assert.equal(await page.getByRole('link', { name: /content audit #4 Checkout audit/i }).count(), 1);

        await page.setViewportSize({ width: 320, height: 640 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        assert.deepEqual(errors, []);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
});

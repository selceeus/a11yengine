const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { compile } = require('@tailwindcss/node');
const { Scanner } = require('@tailwindcss/oxide');
const { chromium } = require('../crawler/node_modules/playwright');

test('content audit workspace filters, switches properties and updates report metadata', async () => {
    const root = path.resolve(__dirname, '..');
    const scanner = new Scanner({ sources: [] });
    const candidates = scanner.scanFiles([
        'pages\\content-audit\\index.tsx',
        'components\\ContentAuditPanel.tsx',
        'components\\ui\\button.tsx',
        'components\\ui\\input.tsx',
        'components\\ui\\badge.tsx',
        'components\\ui\\skeleton.tsx',
        'components\\ui\\spinner.tsx',
    ].map((file) => ({
        content: fs.readFileSync(path.join(root, 'resources', 'js', file), 'utf8'),
        extension: 'tsx',
    })));
    const cssDirectory = path.join(root, 'resources', 'css');
    const tailwind = await compile(
        fs.readFileSync(path.join(cssDirectory, 'app.css'), 'utf8'),
        { base: cssDirectory, onDependency() {} },
    );
    const css = tailwind.build(candidates);
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Index from './resources/js/pages/content-audit/index';
                window.generated = false;
                window.requests = [];
                window.fetch = async (url, options = {}) => {
                    window.requests.push({url, method: options.method || 'GET'});
                    const propertyId = Number(url.match(/properties\\/(\\d+)/)[1]);
                    await new Promise((resolve, reject) => {
                        const timer = setTimeout(resolve, 150);
                        options.signal?.addEventListener('abort', () => {
                            clearTimeout(timer);
                            reject(new DOMException('Aborted', 'AbortError'));
                        }, { once: true });
                    });
                    const isPost = options.method === 'POST';
                    if (isPost) window.generated = true;
                    const regenerated = window.generated && propertyId === 2;
                    const reportStatus = propertyId === 6 ? null : ({3: 'pending', 4: 'processing', 5: 'failed'}[propertyId] || 'completed');
                    const issue = {
                        page_url: 'https://example.test/' + 'very-long-path-'.repeat(14),
                        issue_id: propertyId * 10, rule_key: 'link-name', category: 'link_text',
                        issue_type: propertyId === 1 ? 'Alpha vague link' : 'Beta vague link',
                        element_html: '<a href="' + 'long-url'.repeat(50) + '">Click here</a>',
                        current_text: 'Click here', issue: 'Link text is unclear',
                        suggestion: 'Use a descriptive label', suggested_alt_text: null,
                        severity: 'serious', wcag_criteria: '2.4.4', writer_note: 'Rewrite the label',
                        developer_note: null,
                    };
                    return Response.json({
                        id: regenerated ? 202 : propertyId * 100 + 1,
                        status: isPost ? 'processing' : reportStatus,
                        content_issues: regenerated ? [] : [issue],
                        total_issues: regenerated ? 0 : propertyId + 1,
                        pages_analyzed: propertyId, reading_metrics: [],
                        avg_reading_level: null, avg_reading_time_seconds: null,
                        generated_at: '2026-01-02T00:00:00Z', error_message: null,
                    });
                };
                createRoot(document.getElementById('root')).render(
                    <Index properties={location.search === '?empty' ? [] : [
                        {id: 1, name: 'Alpha Property', base_url: 'https://alpha.example', latestAudit: null},
                        {id: 2, name: 'Beta Property', base_url: 'https://beta.example', latestAudit: {id: 201, status: 'completed', total_issues: 3, pages_analyzed: 2, generated_at: null}},
                        {id: 3, name: 'Gamma Property', base_url: 'https://gamma.example', latestAudit: {id: 301, status: 'pending', total_issues: 0, pages_analyzed: 0, generated_at: null}},
                        {id: 4, name: 'Delta Property', base_url: 'https://delta.example', latestAudit: {id: 401, status: 'processing', total_issues: 0, pages_analyzed: 0, generated_at: null}},
                        {id: 5, name: 'Epsilon Property', base_url: 'https://epsilon.example', latestAudit: {id: 501, status: 'failed', total_issues: null, pages_analyzed: null, generated_at: null}},
                        {id: 6, name: 'Zeta Property', base_url: 'https://zeta.example', latestAudit: null},
                    ]} />
                );
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        alias: { '@': path.join(root, 'resources', 'js') },
        bundle: true,
        write: false,
        format: 'iife',
        plugins: [{
            name: 'content-workspace-shell',
            setup(build) {
                build.onResolve(
                    { filter: /^(@inertiajs\/react|@\/layouts\/app-layout|@\/actions\/App\/Http\/Controllers\/PropertyController)$/ },
                    (args) => ({ path: args.path, namespace: 'workspace-shell' }),
                );
                build.onLoad({ filter: /.*/, namespace: 'workspace-shell' }, ({ path: importPath }) => ({
                    resolveDir: root,
                    loader: 'tsx',
                    contents: importPath.includes('app-layout')
                        ? "import React from 'react'; export default function Layout({children}) { return <main>{children}</main>; }"
                        : importPath.includes('PropertyController')
                          ? "export const show = (id) => ({url: '/properties/' + id}); export const create = () => ({url: '/properties/create'});"
                          : "import React from 'react'; export const Head = () => null; export const Link = ({children, ...props}) => <a {...props}>{children}</a>;",
                }));
            },
        }],
    });
    const server = http.createServer((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(`<html lang="en"><head><title>Content audit workspace test</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text}</script></body></html>`);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        const url = `http://127.0.0.1:${server.address().port}`;
        await page.goto(url);
        const search = page.getByRole('searchbox', { name: 'Find a property' });
        await page.getByRole('heading', { name: 'Alpha Property' }).waitFor();
        await page.getByRole('button', { name: /Alpha vague link/ }).waitFor();
        assert.deepEqual(await page.locator('dl dd').allTextContents(), ['2', '1']);
        assert.equal(await page.getByRole('link', { name: 'Full audit report' }).getAttribute('href'), '/content-audit/101');
        await page.getByRole('button', { name: /Alpha Property.*2 issues/ }).waitFor();

        const statusFilter = page.getByLabel('Filter by audit status');
        for (const [status, propertyName, expectedCount] of [
            ['pending', 'Gamma Property', 1],
            ['processing', 'Delta Property', 1],
            ['completed', 'Alpha Property', 2],
            ['failed', 'Epsilon Property', 1],
            ['not-generated', 'Zeta Property', 1],
        ]) {
            const label = status === 'not-generated' ? 'Not generated' : status[0].toUpperCase() + status.slice(1);
            await statusFilter.selectOption(status);
            await page.getByRole('button', { name: new RegExp(propertyName) }).waitFor();
            assert.equal(await page.getByRole('button', { name: /Property/ }).count(), expectedCount);
            await page.getByRole('status').filter({
                hasText: `${expectedCount} ${expectedCount === 1 ? 'property' : 'properties'} found for audit status ${label}. Showing ${propertyName}.`,
            }).waitFor();
        }
        await statusFilter.selectOption('all');
        await page.getByRole('status').filter({
            hasText: 'Audit status filter cleared. 6 properties found. Showing Alpha Property.',
        }).waitFor();

        await statusFilter.selectOption('pending');
        await search.fill('gamma.example');
        await page.getByRole('button', { name: /Gamma Property/ }).waitFor();
        await search.fill('no-match');
        await page.getByText('No properties match the current filters.').waitFor();
        await page.getByRole('button', { name: 'Clear all filters' }).waitFor();
        await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
        assert.equal(await search.inputValue(), '');
        assert.equal(await statusFilter.inputValue(), 'all');
        assert.equal(await search.evaluate((element) => document.activeElement === element), true);
        await page.getByRole('status').filter({
            hasText: 'Filters cleared. 6 properties found. Showing Alpha Property.',
        }).waitFor();

        await search.fill('BETA.EXAMPLE');
        await page.getByRole('status').filter({ hasText: '1 property found for search “BETA.EXAMPLE”. Showing Beta Property.' }).waitFor();
        await page.getByRole('button', { name: /Beta vague link/ }).waitFor();
        assert.equal(await page.getByRole('button', { name: /Alpha Property/ }).count(), 0);
        await search.fill('');
        await page.getByRole('status').filter({
            hasText: 'Search cleared. 6 properties found. Showing Alpha Property.',
        }).waitFor();
        await page.getByRole('heading', { name: 'Alpha Property' }).waitFor();

        const beta = page.getByRole('button', { name: /Beta Property/ });
        await beta.focus();
        await page.keyboard.press('Enter');
        await page.getByRole('status').filter({ hasText: 'Loading content audit.' }).waitFor();
        assert.equal(await page.getByRole('button', { name: /Alpha vague link/ }).count(), 0);
        await page.getByRole('button', { name: /Beta vague link/ }).waitFor();
        assert.equal(await beta.getAttribute('aria-pressed'), 'true');
        assert.equal(await beta.evaluate((element) => document.activeElement === element), true);
        assert.deepEqual(await page.locator('dl dd').allTextContents(), ['3', '2']);
        assert.equal(await page.getByRole('link', { name: 'Property details' }).getAttribute('href'), '/properties/2');

        await statusFilter.selectOption('failed');
        await search.fill('no-match');
        await page.getByText('No properties match the current filters.').waitFor();
        await page.getByRole('button', { name: 'Clear all filters' }).waitFor();
        assert.equal(await page.getByRole('button', { name: /vague link/ }).count(), 0);
        await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
        assert.equal(await search.evaluate((element) => document.activeElement === element), true);
        assert.equal(await search.inputValue(), '');
        assert.equal(await statusFilter.inputValue(), 'all');
        await page.getByRole('heading', { name: 'Beta Property' }).waitFor();
        await page.getByRole('button', { name: /Beta vague link/ }).waitFor();

        const issueToggle = page.getByRole('button', { name: /Beta vague link/ });
        assert.equal(await issueToggle.locator('a').count(), 0);
        await page.setViewportSize({ width: 320, height: 700 });
        await issueToggle.click();
        assert.equal(await issueToggle.getAttribute('aria-expanded'), 'true');
        await page.getByText('Use a descriptive label').waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        const issueLink = page.getByRole('link', { name: 'Issue #20' });
        await issueLink.focus();
        assert.equal(await issueLink.evaluate((element) => document.activeElement === element), true);

        await page.getByRole('button', { name: 'Regenerate', exact: true }).click();
        await page.getByText('Analysing page content…', { exact: true }).waitFor();
        await page.getByRole('status').filter({ hasText: 'Content audit complete: 0 issues across 2 pages.' }).waitFor();
        assert.deepEqual(await page.locator('dl dd').allTextContents(), ['0', '2']);
        assert.equal(await page.getByRole('link', { name: 'Full audit report' }).getAttribute('href'), '/content-audit/202');
        assert.equal(await page.getByRole('button', { name: 'Export Content Audit CSV' }).count(), 0);
        assert.equal(await page.evaluate(() => window.requests.filter((request) => request.method === 'POST').length), 1);

        await page.goto(`${url}?empty`);
        await page.getByRole('heading', { name: 'Add a property to get started' }).waitFor();
        assert.equal(await page.getByRole('link', { name: 'Add property' }).getAttribute('href'), '/properties/create');
        assert.deepEqual(await page.evaluate(() => window.requests), []);
        assert.deepEqual(errors, []);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});

const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { compile } = require('@tailwindcss/node');
const { chromium } = require('../crawler/node_modules/playwright');

test('cluster details opens the issues for the selected report and cluster', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Show from './resources/js/pages/issue-clusters/show';
                const item = (name, issue_ids) => ({
                    cluster_name: name, common_component: null, recommended_fix: 'Fix it',
                    severity: 'high', priority: 'high', issue_ids,
                    wcag_categories: [], affected_pages: 1, ai_notes: '',
                });
                const cluster = {
                    id: 27, status: location.search === '?failed' ? 'failed' : 'completed', total_clusters: 2, open_issues_analyzed: 3,
                    generated_at: null, error_message: null,
                    property: location.search ? null : {id: 14, name: 'Site', base_url: 'https://example.test'},
                    clusters: [item('First cluster', [1, 2]), item('Second cluster', [3])],
                };
                window.requests = [];
                window.fetch = async (url) => {
                    window.requests.push(url);
                    if (url.includes('/clusters/0/')) return new Response('', {status: 500});
                    return Response.json({
                        issues: [{id: 3, rule_key: 'image-alt', severity: 'high', status: 'open',
                            wcag_category: null, wcag_criteria: '1.1.1', occurrence_count: 2,
                            last_detected_at: null, due_date: null, property: {id: 14, name: 'Site'},
                            assigned_user_id: null, assigned_user: null}],
                        users: [], can_assign: false,
                    });
                };
                createRoot(document.getElementById('root')).render(<Show cluster={cluster} />);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [{
            name: 'mock-shell',
            setup(build) {
                build.onResolve(
                    { filter: /^(@inertiajs\/react|@\/layouts\/app-layout)$/ },
                    (args) => ({ path: args.path, namespace: 'test' }),
                );
                build.onLoad({ filter: /.*/, namespace: 'test' }, (args) => ({
                    resolveDir: root,
                    loader: 'jsx',
                    contents: args.path.includes('app-layout')
                        ? "import React from 'react'; export default function Layout({children}) { return <main>{children}</main>; }"
                        : "import React from 'react'; export const Head = () => null; export const Link = ({children, ...props}) => <a {...props}>{children}</a>;",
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
        response.end(`<html lang="en"><div id="root"></div><script>${bundle.outputFiles[0].text}</script></html>`);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        const url = `http://127.0.0.1:${server.address().port}`;
        await page.goto(url);
        const first = page.getByRole('button', { name: 'View issues in First cluster' });
        const second = page.getByRole('button', { name: 'View issues in Second cluster' });
        const download = page.getByRole('button', { name: 'Download report' });
        await download.focus();
        await page.keyboard.press('Enter');
        const menu = page.getByRole('menu');
        const formats = ['html', 'pdf', 'csv', 'json'];
        const items = menu.getByRole('menuitem');
        assert.equal(await items.count(), formats.length);
        for (const [index, format] of formats.entries()) {
            assert.equal(await items.nth(index).getAttribute('href'), `/issue-clusters/27/export/${format}`);
        }
        await page.keyboard.press('ArrowDown');
        assert.equal(await items.nth(1).evaluate((element) => element === document.activeElement), true);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.activeElement?.textContent?.includes('Download report'));
        await second.focus();
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog', { name: 'Issues in Second cluster' });
        await dialog.getByRole('rowheader', { name: 'image-alt' }).waitFor();
        assert.equal(await dialog.getByRole('status').getByText('1 issue loaded.').count(), 1);
        await page.keyboard.press('Tab');
        assert.equal(await dialog.evaluate((element) => element.contains(document.activeElement)), true);
        assert.deepEqual(await page.evaluate(() => window.requests), [
            '/api/properties/14/issue-clusters/27/clusters/1/issues',
        ]);
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await second.waitFor({ state: 'visible' });
        await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'View issues in Second cluster');
        await first.click();
        await page.getByRole('dialog', { name: 'Issues in First cluster' })
            .getByRole('alert').getByText('Could not load the cluster issues. Close the dialog and try again.').waitFor();
        assert.equal(await page.getByRole('rowheader', { name: 'image-alt' }).count(), 0);
        assert.deepEqual(await page.evaluate(() => window.requests), [
            '/api/properties/14/issue-clusters/27/clusters/1/issues',
            '/api/properties/14/issue-clusters/27/clusters/0/issues',
        ]);
        await page.goto(`${url}/?no-property`);
        await page.getByRole('heading', { name: 'First cluster' }).waitFor();
        assert.equal(await page.getByRole('button', { name: /View issues in/ }).count(), 0);
        await page.goto(`${url}/?failed`);
        await page.getByRole('heading', { name: 'First cluster' }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Download report' }).count(), 0);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
test('issue cluster panel displays the names and components returned by the API', async () => {
    const root = path.resolve(__dirname, '..');
    const tailwind = await compile('@import "tailwindcss" source(none);', {
        base: root,
        onDependency() {},
    });
    const css = tailwind.build([
        '@container', 'grid', 'grid-cols-1', 'gap-4', '@2xl:grid-cols-2',
        '@4xl:grid-cols-3', '@5xl:grid-cols-3', 'col-span-full', 'min-w-0',
        'flex', 'flex-wrap', 'flex-1', '[overflow-wrap:anywhere]', 'p-4',
    ]);
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import { IssueClusterPanel } from './resources/js/components/IssueClusterPanel';
                window.fetch = async (url, options) => {
                    if (url.includes('/api/issues/')) {
                        if (window.failAssignment) return new Response(JSON.stringify({message: 'Assignment failed.'}), {status: 403});
                        return Response.json({assigned_user: {id: 10, name: 'Alex', email: 'alex@example.test'}, assigned_user_id: 10, status: 'in_progress'});
                    }
                    if (url.includes('/clusters/')) {
                        if (window.failLoading) return new Response('', {status: 500});
                        if (window.emptyCluster) return Response.json({issues: [], users: [], can_assign: false});
                        const id = url.includes('/clusters/1/') ? 1 : 3;
                        return Response.json({
                            issues: [{id, rule_key: id === 1 ? 'image-alt' : 'other-rule', severity: 'high', status: 'open', wcag_category: 'text-alternatives', wcag_criteria: '1.1.1', occurrence_count: 2, last_detected_at: '2026-01-01', due_date: null, property: {id: 1, name: 'Website'}, assigned_user_id: null, assigned_user: null}],
                            users: [{id: 10, name: 'Alex', email: 'alex@example.test'}],
                            can_assign: !window.readOnly,
                        });
                    }
                    return new Response(JSON.stringify({
                    id: 8,
                    status: 'completed',
                    clusters: [
                        {cluster_name: 'Other issues', common_component: null, priority: 'low', severity: 'medium', wcag_categories: [], recommended_fix: '', ai_notes: '  +1+1', issue_ids: [3]},
                        {cluster_name: 'Missing image descriptions', common_component: 'ProductCard', priority: 'high', severity: 'high', wcag_categories: [], recommended_fix: '', ai_notes: '', issue_ids: [1, 2]},
                        {cluster_name: 'Form issues', common_component: 'Form', priority: 'medium', severity: 'medium', wcag_categories: [], recommended_fix: '', ai_notes: '', issue_ids: [4]},
                        {cluster_name: 'Missing labels', common_component: 'Input', priority: 'high', severity: 'high', wcag_categories: [], recommended_fix: '', ai_notes: '', issue_ids: [5]},
                        {cluster_name: 'Keyboard access', common_component: '=1+2', priority: 'high', severity: 'high', wcag_categories: ['2.1.1', '2.4.3'], recommended_fix: '', ai_notes: 'Quoted "text",\\nsecond line', issue_ids: [6]},
                        {cluster_name: 'Contrast issues', common_component: 'LongUnbrokenComponentName'.repeat(8), priority: 'high', severity: 'high', wcag_categories: [], recommended_fix: '', ai_notes: '', issue_ids: [7]},
                    ].filter((cluster) => window.location.search !== '?empty' && (!window.location.search || cluster.priority === 'low')),
                    total_clusters: 6,
                    open_issues_analyzed: 7,
                    generated_at: '2026-01-02T00:00:00Z',
                    error_message: null,
                }), {status: 200, headers: {'Content-Type': 'application/json'}});
                };
                createRoot(document.getElementById('root')).render(<IssueClusterPanel propertyId={1} />);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        alias: { '@': path.join(root, 'resources', 'js') },
        bundle: true,
        write: false,
        format: 'iife',
    });
    const server = http.createServer((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(`<style>${css}</style><div id="root"></div><script>${bundle.outputFiles[0].text}</script>`);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        const errors = [];
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        await page.getByText('Missing image descriptions', { exact: true }).waitFor();
        assert.equal(await page.getByText('ProductCard', { exact: true }).isVisible(), true);
        assert.equal(await page.getByText('Other issues', { exact: true }).isVisible(), true);
        assert.equal(await page.getByText('Issue Count:').count(), 6);
        assert.deepEqual(await page.locator('section > h4').allTextContents(), [
            'high priority', 'medium priority', 'low priority',
        ]);
        assert.deepEqual(await page.locator('section').first().locator('h5').allTextContents(), [
            'Missing image descriptions', 'Missing labels', 'Keyboard access', 'Contrast issues',
        ]);
        assert.deepEqual(await page.locator('section').nth(1).locator('h5').allTextContents(), ['Form issues']);
        assert.deepEqual(await page.locator('section').nth(2).locator('h5').allTextContents(), ['Other issues']);
        const exportButton = page.getByRole('button', { name: 'Export Issue Clusters CSV' });
        await exportButton.focus();
        const downloadPromise = page.waitForEvent('download');
        await page.keyboard.press('Enter');
        const download = await downloadPromise;
        assert.equal(download.suggestedFilename(), 'issue-clusters-property-1-report-8.csv');
        const chunks = [];
        for await (const chunk of await download.createReadStream()) chunks.push(chunk);
        const bytes = Buffer.concat(chunks);
        assert.equal(bytes.subarray(0, 3).toString('hex'), 'efbbbf');
        const { csvParse } = await import('d3-dsv');
        const rows = csvParse(bytes.subarray(3).toString('utf8'));
        assert.deepEqual(rows.map((row) => row.Cluster), [
            'Missing image descriptions', 'Missing labels', 'Keyboard access', 'Contrast issues', 'Form issues', 'Other issues',
        ]);
        assert.equal(rows[2].Component, "'=1+2");
        assert.equal(rows[2]['WCAG categories'], '2.1.1, 2.4.3');
        assert.equal(rows[2].Notes, 'Quoted "text",\nsecond line');
        assert.equal(rows[0]['Issue count'], '2');
        assert.equal(rows[0]['Issue IDs'], '1, 2');
        assert.equal(rows[0]['Issues analysed'], '7');
        assert.equal(rows[0].Clusters, '6');
        assert.equal(rows[0]['Generated at'], '2026-01-02T00:00:00Z');
        assert.equal(rows[5].Notes, "'  +1+1");
        await page.evaluate(() => {
            window.originalCreateObjectURL = URL.createObjectURL;
            URL.createObjectURL = () => { throw new Error('Download unavailable'); };
        });
        await exportButton.click();
        assert.equal(await page.getByRole('alert').getByText('Could not export issue clusters. Please try again.').isVisible(), true);
        await page.evaluate(() => { URL.createObjectURL = window.originalCreateObjectURL; });
        for (const [width, columns] of [[320, 1], [800, 2], [1600, 3]]) {
            await page.setViewportSize({ width, height: 900 });
            const layout = await page.locator('section').first().evaluate((section) => ({
                columns: getComputedStyle(section).gridTemplateColumns.split(' ').length,
                pageOverflows: document.documentElement.scrollWidth > document.documentElement.clientWidth,
                cardOverflows: Array.from(section.querySelectorAll('article')).some((card) => card.scrollWidth > card.clientWidth),
            }));
            assert.equal(layout.columns, columns);
            assert.equal(layout.pageOverflows, false);
            assert.equal(layout.cardOverflows, false);
        }
        const trigger = page.getByRole('button', { name: 'View issues in Missing image descriptions' });
        await trigger.click();
        const dialog = page.getByRole('dialog', { name: 'Issues in Missing image descriptions' });
        await dialog.getByRole('rowheader', { name: 'image-alt' }).waitFor();
        assert.deepEqual(await dialog.getByRole('columnheader').allTextContents(), [
            'Severity', 'Rule', 'Status', 'WCAG', 'Occurrences', 'Last detected', 'Due', 'Property', 'Assigned to', 'Actions',
        ]);
        assert.equal(await dialog.getByText('Some issues in this cluster are no longer available.', { exact: true }).isVisible(), true);
        const assigner = dialog.getByRole('combobox', { name: 'Assignee for image-alt (issue 1)' });
        await assigner.click();
        await page.getByRole('option', { name: 'Alex' }).click();
        await dialog.getByText('Assigned to Alex.').waitFor();
        assert.equal(await dialog.getByRole('row').last().getByText('in progress').isVisible(), true);
        await page.evaluate(() => { window.failAssignment = true; });
        await assigner.click();
        await page.getByRole('option', { name: 'Unassigned' }).click();
        await dialog.getByText('Assignment failed.').waitFor();
        assert.equal(await assigner.innerText(), 'Alex');
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await trigger.evaluate((element) => new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('Focus was not returned to the trigger')), 2000);
            function checkFocus() {
                if (document.activeElement === element) {
                    clearTimeout(timeout);
                    resolve();
                } else {
                    requestAnimationFrame(checkFocus);
                }
            }
            checkFocus();
        }));

        await page.evaluate(() => { window.failLoading = true; });
        await page.getByRole('button', { name: 'View issues in Other issues' }).click();
        await page.getByRole('alert').getByText('Could not load the cluster issues. Close the dialog and try again.').waitFor();
        await page.keyboard.press('Escape');
        await page.evaluate(() => { window.failLoading = false; });
        await page.getByRole('button', { name: 'View issues in Other issues' }).click();
        await page.getByRole('dialog').getByRole('rowheader', { name: 'other-rule' }).waitFor();
        await page.keyboard.press('Escape');
        await page.evaluate(() => { window.readOnly = true; });
        await page.getByRole('button', { name: 'View issues in Other issues' }).click();
        await page.getByRole('dialog').getByRole('rowheader', { name: 'other-rule' }).waitFor();
        assert.equal(await page.getByRole('dialog').getByRole('combobox').count(), 0);
        await page.keyboard.press('Escape');
        await page.evaluate(() => { window.emptyCluster = true; });
        await page.getByRole('button', { name: 'View issues in Other issues' }).click();
        await page.getByRole('dialog').getByText('No issues in this cluster are currently available.').waitFor();
        await page.keyboard.press('Escape');
        await page.goto(`http://127.0.0.1:${server.address().port}/?single`);
        await page.getByText('Other issues', { exact: true }).waitFor();
        assert.deepEqual(await page.locator('section > h4').allTextContents(), ['low priority']);
        await page.goto(`http://127.0.0.1:${server.address().port}/?empty`);
        await page.getByRole('button', { name: 'Regenerate' }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Export Issue Clusters CSV' }).count(), 0);
        assert.deepEqual(errors, []);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});

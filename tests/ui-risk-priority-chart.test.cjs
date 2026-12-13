const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('risk advisory feeds priority data to the real Chart.js chart when properties change', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React, { useState } from 'react';
                import { createRoot } from 'react-dom/client';
                import './resources/js/lib/chartSetup';
                import { RiskPriorityPanel } from './resources/js/components/RiskPriorityPanel';
                import { PriorityRiskMap } from './resources/js/components/charts/PriorityRiskMap';
                const priority = (id) => ({
                    rank: id, issue_id: id, title: 'Issue ' + id, rule_key: 'rule',
                    severity: 'serious', risk_reduction_score: 10 * id, ease_of_remediation: 'easy',
                    user_impact: 'high', compliance_importance: 'high', affected_pages: 1,
                    affected_page_urls: ['https://example.test/' + id], quick_win: false, rationale: 'Fix it'
                });
                window.fetch = async (url) => {
                    const id = Number(url.match(/\\/(?:properties|sites)\\/(\\d+)/)[1]);
                    return new Response(JSON.stringify(url.includes('risk-map')
                        ? [{url: 'https://example.test/' + id, riskScore: 50, issueCount: id, lighthouseAccessibility: 90}]
                        : {status: 'completed', priorities: [priority(id)], total_recommendations: 1, issues_analyzed: 1, generated_at: null}
                    ), {status: 200, headers: {'Content-Type': 'application/json'}});
                };
                function App() {
                    const [id, setId] = useState(1);
                    const [priorities, setPriorities] = useState([]);
                    return <>
                        <button onClick={() => {setPriorities([]); setId(2);}}>Switch property</button>
                        <RiskPriorityPanel key={id} propertyId={id} onPrioritiesChange={setPriorities} />
                        <PriorityRiskMap key={id} siteId={id} priorityItems={priorities} />
                    </>;
                }
                createRoot(document.getElementById('root')).render(<App />);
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
        response.end(
            `<div id="root"></div><script>${bundle.outputFiles[0].text}</script>`,
        );
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        const summary = page.getByText('View priority risk by page data table');
        await summary.click();
        const table = page.getByRole('table', {
            name: 'Priority risk by page',
        });
        await table.getByText('10', { exact: true }).waitFor();
        assert.deepEqual(await table.locator('tbody td').allTextContents(), [
            'https://example.test/1',
            '50',
            'Medium',
            '1',
            '90',
            '1',
            '10',
        ]);
        assert.equal(await page.locator('canvas[role="img"]').count(), 1);
        await page.getByRole('button', { name: 'Switch property' }).click();
        await summary.click();
        await table.getByText('20', { exact: true }).waitFor();
        assert.deepEqual(await table.locator('tbody td').allTextContents(), [
            'https://example.test/2',
            '50',
            'Medium',
            '2',
            '90',
            '2',
            '20',
        ]);
        assert.deepEqual(errors, []);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});

test('exports displayed risk priorities safely in the selected order', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import { RiskPriorityPanel } from './resources/js/components/RiskPriorityPanel';
                const priorities = [
                    {rank: 1, issue_id: 12, title: 'Café, "image"', rule_key: 'image-alt',
                     severity: 'critical', risk_reduction_score: 90, ease_of_remediation: 'easy',
                     user_impact: 'high', compliance_importance: 'high', affected_pages: 2,
                     affected_page_urls: ['https://example.test/a', 'https://example.test/b'],
                     quick_win: true, rationale: 'Line one\\nLine two'},
                    {rank: 2, issue_id: 34, title: '=1+2', rule_key: 'label',
                     severity: 'moderate', risk_reduction_score: 30, ease_of_remediation: 'complex',
                     user_impact: 'medium', compliance_importance: 'low', affected_pages: 1,
                     affected_page_urls: [], quick_win: false, rationale: '  +danger'}
                ];
                window.fetch = async () => Response.json({
                    id: 8, status: location.search === '?pending' ? 'processing' : 'completed',
                    priorities: location.search === '?empty' ? [] : priorities,
                    total_recommendations: 2, issues_analyzed: 4, generated_at: '2026-01-02T00:00:00Z',
                });
                createRoot(document.getElementById('root')).render(<RiskPriorityPanel propertyId={7} />);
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
        response.end(`<div id="root"></div><script>${bundle.outputFiles[0].text}</script>`);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        const exportButton = page.getByRole('button', { name: 'Export Risk Priorities CSV' });
        await exportButton.waitFor();
        await page.getByRole('heading', { name: 'Start with these' }).waitFor();
        await page
            .getByRole('heading', { name: 'Café, "image"', level: 5 })
            .waitFor();
        const priorityTable = page.getByRole('table', {
            name: 'All risk priorities, ranked by recommendation order.',
        });
        await priorityTable.waitFor();
        assert.equal(
            await priorityTable.locator('thead th[scope="col"]').count(),
            9,
        );
        assert.equal(
            await priorityTable.locator('tbody th[scope="row"]').count(),
            2,
        );
        const priorityRegion = page.getByRole('region', {
            name: 'All risk priorities',
        });
        await priorityRegion.focus();
        assert.equal(
            await priorityRegion.evaluate(
                (element) => document.activeElement === element,
            ),
            true,
        );
        await page.getByRole('button', { name: 'Rank' }).click();
        await exportButton.focus();
        const pendingDownload = page.waitForEvent('download');
        await page.keyboard.press('Enter');
        const download = await pendingDownload;
        assert.equal(download.suggestedFilename(), 'risk-advisory-property-7-report-8.csv');
        const chunks = [];
        for await (const chunk of await download.createReadStream()) chunks.push(chunk);
        const bytes = Buffer.concat(chunks);
        assert.equal(bytes.subarray(0, 3).toString('hex'), 'efbbbf');
        const { csvParse } = await import('d3-dsv');
        const rows = csvParse(bytes.subarray(3).toString('utf8'));
        assert.deepEqual(rows.map((row) => row.Rank), ['2', '1']);
        assert.equal(rows[0].Issue, "'=1+2");
        assert.equal(rows[0].Rationale, "'  +danger");
        assert.equal(rows[0]['Quick win'], 'No');
        assert.equal(rows[1].Issue, 'Café, "image"');
        assert.equal(rows[1]['Affected page URLs'], 'https://example.test/a\nhttps://example.test/b');
        assert.equal(rows[1].Rationale, 'Line one\nLine two');
        assert.equal(rows[1]['Issue ID'], '12');
        assert.equal(rows[1]['Quick win'], 'Yes');
        assert.equal(rows[1]['Risk reduction'], '90');
        assert.equal(rows[1]['Generated at'], '2026-01-02T00:00:00Z');
        assert.equal(rows[1].Recommendations, '2');
        assert.equal(rows[1]['Issues analysed'], '4');
        assert.equal(await exportButton.evaluate((element) => document.activeElement === element), true);

        await page.evaluate(() => { URL.createObjectURL = () => { throw new Error('Unavailable'); }; });
        await exportButton.click();
        await page.getByRole('alert').getByText('Could not export risk priorities. Please try again.').waitFor();
        await page.goto(`http://127.0.0.1:${server.address().port}/?empty`);
        await page
            .locator('p.text-sm')
            .filter({ hasText: 'No open issues found to prioritise.' })
            .waitFor();
        assert.equal(await page.getByRole('button', { name: 'Export Risk Priorities CSV' }).count(), 0);
        await page.goto(`http://127.0.0.1:${server.address().port}/?pending`);
        await page.getByText('Analysing and ranking your open issues…').waitFor();
        assert.equal(await page.getByRole('button', { name: 'Export Risk Priorities CSV' }).count(), 0);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});

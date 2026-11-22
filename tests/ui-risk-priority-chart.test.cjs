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

const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('exports every content audit issue safely regardless of the active category filter', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import { ContentAuditPanel } from './resources/js/components/ContentAuditPanel';
                const issues = [
                    {page_url: 'https://example.test/a', issue_id: 12, rule_key: 'link-name', category: 'link_text',
                     issue_type: 'Vague link', element_html: '<a href="/x">Click "here"</a>', current_text: 'Click here',
                     issue: 'Link text, unclear', suggestion: 'Line one\\nLine two', suggested_alt_text: null,
                     severity: 'serious', wcag_criteria: '2.4.4', writer_note: 'Rewrite', developer_note: null},
                    {page_url: 'https://example.test/b', issue_id: null, rule_key: 'image-alt', category: 'alt_text',
                     issue_type: 'Missing alt', element_html: null, current_text: null,
                     issue: '=HYPERLINK("x")', suggestion: '  @danger', suggested_alt_text: '',
                     severity: 'critical', wcag_criteria: '1.1.1', writer_note: null, developer_note: 'Add alt'}
                ];
                window.fetch = async (_url, options = {}) => {
                    if (location.search === '?load-error' && !window.retried ||
                        location.search === '?generate-error' && options.method === 'POST') {
                        return new Response('Unavailable', { status: 500 });
                    }
                    return Response.json({
                    id: 9, status: location.search === '?pending' ? 'processing' : 'completed',
                    content_issues: location.search === '?empty' ? [] : issues,
                    total_issues: 2, pages_analyzed: 2,
                    reading_metrics: [{page_url: 'https://example.test/a', reading_level: 'Grade 8',
                        reading_time: '1 min', reading_time_seconds: 60, word_count: 1200, flesch_score: 61.6}],
                    avg_reading_level: 'Grade 8', avg_reading_time_seconds: 60,
                    generated_at: '2026-01-02T00:00:00Z', error_message: null,
                    });
                };
                createRoot(document.getElementById('root')).render(<ContentAuditPanel propertyId={7} />);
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
        const exportButton = page.getByRole('button', { name: 'Export Content Audit CSV' });
        await exportButton.waitFor();
        const issueToggle = page.getByRole('button', { name: /Vague link/ });
        assert.equal(await issueToggle.locator('a').count(), 0);
        assert.equal(await page.getByRole('link', { name: 'Issue #12' }).getAttribute('href'), '/issues/12');
        await issueToggle.focus();
        await page.keyboard.press('Enter');
        assert.equal(await issueToggle.getAttribute('aria-expanded'), 'true');
        await page.getByRole('button', { name: /^Images/ }).click();
        assert.equal(await page.getByRole('button', { name: /Missing alt/ }).getAttribute('aria-expanded'), 'false');
        await page.getByRole('button', { name: /^Links/ }).click();
        assert.equal(await issueToggle.getAttribute('aria-expanded'), 'false');
        await exportButton.focus();
        const pendingDownload = page.waitForEvent('download');
        await page.keyboard.press('Enter');
        const download = await pendingDownload;
        assert.equal(download.suggestedFilename(), 'content-audit-property-7-report-9.csv');
        const chunks = [];
        for await (const chunk of await download.createReadStream()) chunks.push(chunk);
        const bytes = Buffer.concat(chunks);
        assert.equal(bytes.subarray(0, 3).toString('hex'), 'efbbbf');
        const { csvParse } = await import('d3-dsv');
        const rows = csvParse(bytes.subarray(3).toString('utf8'));
        assert.equal(rows.length, 2);
        assert.equal(rows[0]['Page URL'], 'https://example.test/a');
        assert.equal(rows[0].Category, 'Links');
        assert.equal(rows[0].Issue, 'Link text, unclear');
        assert.equal(rows[0]['Element HTML'], '<a href="/x">Click "here"</a>');
        assert.equal(rows[0].Suggestion, 'Line one\nLine two');
        assert.equal(rows[0]['Issue ID'], '12');
        assert.equal(rows[0]['Reading level'], 'Grade 8');
        assert.equal(rows[0]['Word count'], '1200');
        assert.equal(rows[0]['Flesch score'], '62');
        assert.equal(rows[0]['Total issues'], '2');
        assert.equal(rows[0]['Pages analysed'], '2');
        assert.equal(rows[1].Category, 'Images');
        assert.equal(rows[1].Issue, "'=HYPERLINK(\"x\")");
        assert.equal(rows[1].Suggestion, "'  @danger");
        assert.equal(rows[1]['Issue ID'], '');
        assert.equal(rows[1]['Reading level'], '');
        assert.equal(await exportButton.evaluate((element) => document.activeElement === element), true);

        await page.evaluate(() => { URL.createObjectURL = () => { throw new Error('Unavailable'); }; });
        await exportButton.click();
        await page.getByRole('alert').getByText('Could not export the content audit. Please try again.').waitFor();
        await page.goto(`http://127.0.0.1:${server.address().port}/?empty`);
        await page.getByText('No issues in this category.').waitFor();
        assert.equal(await page.getByRole('button', { name: 'Export Content Audit CSV' }).count(), 0);
        await page.goto(`http://127.0.0.1:${server.address().port}/?pending`);
        await page.getByText('Analysing page content…').waitFor();
        assert.equal(await page.getByRole('button', { name: 'Export Content Audit CSV' }).count(), 0);
        await page.evaluate(() => { window.fetch = async () => new Response('Unavailable', { status: 500 }); });
        await page.getByRole('alert').getByText('Could not refresh the content audit. Retrying automatically.').waitFor();
        await page.goto(`http://127.0.0.1:${server.address().port}/?load-error`);
        await page.getByRole('alert').getByText('Failed to load content audit data. Please try again.').waitFor();
        assert.equal(await page.getByRole('button', { name: 'Generate Audit' }).isDisabled(), true);
        await page.evaluate(() => { window.retried = true; });
        await page.getByRole('button', { name: 'Retry loading audit' }).click();
        await page.getByRole('button', { name: 'Export Content Audit CSV' }).waitFor();
        assert.equal(await page.getByRole('alert').count(), 0);
        await page.goto(`http://127.0.0.1:${server.address().port}/?generate-error`);
        await page.getByRole('button', { name: 'Regenerate' }).click();
        await page.getByRole('alert').getByText('Failed to start content audit. Please try again.').waitFor();
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});

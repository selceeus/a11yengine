const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { compile } = require('@tailwindcss/node');
const { Scanner } = require('@tailwindcss/oxide');
const { chromium } = require('../crawler/node_modules/playwright');

test('audit show page gates delete and exposes remediation disclosures', async () => {
    const root = path.resolve(__dirname, '..');
    const scanner = new Scanner({ sources: [] });
    const candidates = scanner.scanFiles(
        [
            'pages/audits/show.tsx',
            'components/FindingStatisticsTable.tsx',
            'components/AuditPdfStatistics.tsx',
            'components/ui/button.tsx',
        ].map((file) => ({
            content: fs.readFileSync(
                path.join(root, 'resources', 'js', file),
                'utf8',
            ),
            extension: 'tsx',
        })),
    );
    const tailwind = await compile('@import "tailwindcss" source(none);', {
        base: root,
        onDependency() {},
    });
    const css = tailwind.build(candidates);
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Audit from './resources/js/pages/audits/show';
                import { AuditSummaryCards } from './resources/js/components/AuditSummaryCards';
                const params = new URLSearchParams(location.search);
                const audit = {
                    id: 7, title: 'Accessibility audit', status: 'completed', overall_score: 72,
                    executive_summary: 'First paragraph.\\n\\nSecond paragraph.',
                    compliance_status: { wcag_a: { status: 'pass', notes: '' }, wcag_aa: { status: 'fail', notes: 'Contrast' } },
                    top_risks: [], issue_details: [], legal_precedents: [],
                    scan_statistics: [{ scan_id: 13, scan_date: 'January 1, 2026', total_issues: 5, critical: 1, serious: 1, moderate: 1, minor: 1 }],
                    screen_reader_statistics: [{ scan_id: 13, scan_date: 'January 1, 2026', total_issues: 1, critical: 1, serious: 0, moderate: 0, minor: 0 }],
                    pdf_statistics: [{
                        scan_id: 13, scan_date: 'January 1, 2026', pdf_count: 1, violation_count: 1,
                        documents: [{
                            id: 21, filename: 'handbook.pdf', url: 'https://example.test/handbook.pdf',
                            violation_count: 1,
                        }],
                    }],
                    remediations: [{ priority: 'high', title: 'Fix contrast', description: 'Raise contrast.', steps: ['Edit tokens'], code_example: 'color: #000;' }],
                    error_message: null, generated_at: null, created_at: '2026-01-01', property: null,
                };
                window.deleted = [];
                createRoot(document.getElementById('root')).render(
                    <Audit audit={audit} trend={{ score_delta: 5, trend_direction: 'improving', previous_score: 67, audit_count: 2, history: [] }}
                        canDelete={params.get('canDelete') === '1'} canManageShareLinks={false} canCreateShareLink={false}
                        shareLinks={[]} shareUrl={null} defaultExpiryDate="2027-01-08" />,
                );
                createRoot(document.getElementById('cards')).render(
                    <AuditSummaryCards audits={[{ id: 7, title: 'Recent audit', overall_score: 72, score_delta: 5, trend_direction: 'improving', generated_at: null, property: null }]} />,
                );
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [
            {
                name: 'mock-shell',
                setup(build) {
                    build.onResolve(
                        {
                            filter: /^(@inertiajs\/react|@\/layouts\/app-layout)$/,
                        },
                        (args) => ({ path: args.path, namespace: 'test' }),
                    );
                    build.onLoad(
                        { filter: /.*/, namespace: 'test' },
                        (args) => ({
                            resolveDir: root,
                            loader: 'jsx',
                            contents: args.path.includes('app-layout')
                                ? "import React from 'react'; export default function Layout({children}) { return <main>{children}</main>; }"
                                : "import React from 'react'; export const Head = () => null; export const Link = ({children, ...props}) => <a {...props}>{children}</a>; export const router = { reload() {}, delete(url) { window.deleted.push(url); } }; export const useForm = (data) => ({ data, errors: {}, processing: false, post() {}, setData() {} });",
                        }),
                    );
                },
            },
        ],
        alias: { '@': path.join(root, 'resources', 'js') },
        bundle: true,
        write: false,
        format: 'iife',
    });
    const server = http.createServer((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(
            `<html lang="en"><head><title>Audit show test</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><div id="cards"></div><script>${bundle.outputFiles[0].text}</script></body></html>`,
        );
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage({
            viewport: { width: 1280, height: 800 },
        });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        const url = `http://127.0.0.1:${server.address().port}`;

        await page.goto(url);
        await page
            .getByRole('heading', { level: 1, name: 'Accessibility audit' })
            .waitFor();
        assert.equal(
            await page.getByRole('button', { name: 'Delete' }).count(),
            0,
        );
        assert.equal(await page.getByText('+5 vs previous').count(), 0);
        assert.equal(
            await page
                .getByRole('heading', { name: 'Finding statistics' })
                .count(),
            1,
        );
        assert.equal(
            await page
                .getByRole('heading', { name: 'Screen reader violations' })
                .count(),
            1,
        );
        assert.equal(
            await page
                .getByRole('heading', { name: 'PDFs and violations' })
                .count(),
            1,
        );
        assert.equal(await page.getByText('handbook.pdf').count(), 1);
        const pdfTable = page.getByRole('table', {
            name: 'PDF documents for January 1, 2026 (scan #13)',
        });
        assert.deepEqual(
            await pdfTable.getByRole('columnheader').allTextContents(),
            ['PDF', 'Violations'],
        );
        assert.equal(
            await pdfTable
                .getByRole('columnheader', { name: 'Status' })
                .count(),
            0,
        );
        assert.equal(await page.getByText('pdf/untagged').count(), 0);
        assert.equal(await page.getByText(/On narrow screens/).count(), 0);
        assert.equal(
            await page
                .getByRole('table', {
                    name: 'Primary scan violation counts for each completed scan',
                })
                .getByRole('row', { name: /January 1, 2026 \(scan #13\)/ })
                .count(),
            1,
        );
        assert.equal(
            await page
                .getByRole('table', {
                    name: 'Screen reader violation counts for each completed scan',
                })
                .getByRole('row', { name: /January 1, 2026 \(scan #13\)/ })
                .count(),
            1,
        );
        assert.equal(await page.getByText('Informational').count(), 0);
        assert.equal(
            await page
                .getByRole('heading', { name: 'WCAG Compliance' })
                .count(),
            1,
        );
        assert.equal(
            await page
                .getByText(
                    'This AI assessment is not a conformance determination.',
                )
                .count(),
            0,
        );
        assert.equal(await page.getByText('Overall Score').count(), 0);
        assert.equal(
            await page
                .locator('#cards')
                .getByRole('link', { name: 'Recent audit' })
                .count(),
            1,
        );
        assert.equal(await page.locator('#cards').getByText('72').count(), 0);
        assert.equal(
            await page.locator('#cards').getByText('+5 vs prev').count(),
            0,
        );

        await page.goto(`${url}?canDelete=1`);
        page.once('dialog', (dialog) => dialog.accept());
        await page.getByRole('button', { name: 'Delete' }).click();
        assert.deepEqual(await page.evaluate(() => window.deleted), [
            '/audits/7',
        ]);

        await page.getByRole('button', { name: 'details' }).click();
        assert.equal(
            await page
                .getByRole('table', {
                    name: 'Primary scan violation counts for each completed scan',
                })
                .getByRole('row', { name: /January 1, 2026 \(scan #13\)/ })
                .count(),
            1,
        );
        const toggle = page.getByRole('button', { name: /Fix contrast/ });
        assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
        const panel = page.locator(
            `#${await toggle.getAttribute('aria-controls')}`,
        );
        assert.equal(await panel.isVisible(), false);
        await toggle.focus();
        await page.keyboard.press('Enter');
        assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
        assert.equal(await panel.isVisible(), true);
        assert.equal(
            await page
                .getByRole('heading', { level: 3, name: /Fix contrast/ })
                .count(),
            1,
        );

        await page.setViewportSize({ width: 320, height: 640 });
        const statisticsRegion = page.getByRole('region', {
            name: 'Primary scan violation counts for each completed scan',
        });
        await statisticsRegion.focus();
        assert.equal(await statisticsRegion.getAttribute('tabindex'), '0');
        assert.equal(
            await statisticsRegion.evaluate(
                (element) => element.scrollWidth > element.clientWidth,
            ),
            true,
        );
        assert.equal(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
            true,
        );
        assert.deepEqual(errors, []);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});

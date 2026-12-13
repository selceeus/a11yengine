const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { compile } = require('@tailwindcss/node');
const { Scanner } = require('@tailwindcss/oxide');
const { chromium } = require('../crawler/node_modules/playwright');

test('report download menus preserve formats, downloads, sharing permissions and keyboard access', async () => {
    const root = path.resolve(__dirname, '..');
    const sources = [
        'components/report-export-links.tsx',
        'components/share-link-manager.tsx',
        'components/ui/button.tsx',
        'components/ui/dropdown-menu.tsx',
        'components/ui/dialog.tsx',
        ...[
            'audits',
            'governance',
            'conformance-reports',
            'content-audit',
            'risk-advisory',
        ].map((page) => `pages/${page}/show.tsx`),
    ];
    const scanner = new Scanner({ sources: [] });
    const candidates = scanner.scanFiles(
        sources.map((file) => ({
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
                import Governance from './resources/js/pages/governance/show';
                import Conformance from './resources/js/pages/conformance-reports/show';
                import Content from './resources/js/pages/content-audit/show';
                import Risk from './resources/js/pages/risk-advisory/show';
                const params = new URLSearchParams(location.search);
                const kind = params.get('page') || 'audit';
                const sharing = {
                    canManageShareLinks: params.get('canShare') !== '0',
                    canCreateShareLink: params.get('canCreate') !== '0',
                    shareLinks: [], shareUrl: null, defaultExpiryDate: '2027-01-08',
                };
                const report = {
                    id: 7, title: 'Accessibility audit', property: null,
                    status: params.get('status') || 'completed', overall_score: null,
                    executive_summary: null, executive_narrative: null,
                    period_from: '2026-11-01', period_to: '2026-11-30',
                    summary_cards: [], risk_trend: [], severity_breakdown: {},
                    remediation_progress: {}, compliance_status: {}, legal_precedents: [],
                    recommendations: [], content_issues: [], reading_metrics: [], priorities: [],
                };
                const views = {
                    audit: <Audit audit={report} trend={null} {...sharing} />,
                    governance: <Governance report={report} {...sharing} />,
                    conformance: <Conformance report={{
                        ...report, status: params.get('status') || 'published',
                        product_name: 'Sample service', evaluation_date: '2026-12-01',
                        evaluation_methods: [], criteria: [],
                        property: { id: 1, name: 'Sample property', base_url: 'https://example.test' },
                    }} conformanceOptions={[]} canEdit={false} canPublish={false} {...sharing} />,
                    content: <Content audit={report} />,
                    risk: <Risk advisory={report} />,
                };
                createRoot(document.getElementById('root')).render(views[kind]);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [
            {
                name: 'mock-report-shell',
                setup(build) {
                    build.onResolve(
                        {
                            filter: /^(@inertiajs\/react|@\/layouts\/app-layout)$/,
                        },
                        (args) => ({
                            path: args.path,
                            namespace: 'test',
                        }),
                    );
                    build.onLoad(
                        { filter: /.*/, namespace: 'test' },
                        (args) => ({
                            resolveDir: root,
                            loader: 'jsx',
                            contents: args.path.includes('app-layout')
                                ? "import React from 'react'; export default function Layout({children}) { return <main>{children}</main>; }"
                                : `
                            import React, { useState } from 'react';
                            export const Head = () => null;
                            export const Link = ({children, ...props}) => <a {...props}>{children}</a>;
                            export const router = { reload() {}, delete() {} };
                            export function useForm(initial) {
                                const [data, update] = useState(initial);
                                return {
                                    data, errors: {}, processing: false, post() {},
                                    setData(key, value) { update(previous =>
                                        typeof key === 'string' ? {...previous, [key]: value} : key); },
                                };
                            }
                        `,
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
        const format = request.url.match(/\/export\/(html|pdf|csv|json)/)?.[1];
        if (format) {
            response.setHeader('Content-Type', 'application/octet-stream');
            response.setHeader(
                'Content-Disposition',
                `attachment; filename="report.${format}"`,
            );
            response.end(`Report in ${format} format`);
            return;
        }
        response.setHeader('Content-Type', 'text/html');
        response.end(
            `<html lang="en"><head><title>Report actions test</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text}</script></body></html>`,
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
        async function waitForFocus(locator) {
            await page.waitForFunction(
                (node) => node === document.activeElement,
                await locator.elementHandle(),
            );
        }
        const url = `http://127.0.0.1:${server.address().port}`;
        for (const kind of [
            'audit',
            'governance',
            'conformance',
            'content',
            'risk',
        ]) {
            await page.setViewportSize({ width: 1280, height: 800 });
            await page.goto(`${url}?page=${kind}`);
            const trigger = page.getByRole('button', {
                name: 'Download report',
                exact: true,
                includeHidden: true,
            });
            const menu = page.getByRole('menu', { name: 'Download report' });
            await trigger.waitFor();
            assert.equal(await page.getByRole('menuitem').count(), 0);
            await trigger.focus();
            assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
            await page.keyboard.press('Enter');
            await menu.waitFor();
            const formats = ['html', 'pdf', 'csv', 'json'];
            const labels = formats.map((format) =>
                format === 'pdf'
                    ? 'Download tagged PDF report'
                    : `Download ${format.toUpperCase()} report`,
            );
            assert.deepEqual(
                await menu.getByRole('menuitem').allTextContents(),
                labels,
            );
            assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
            for (const [index, format] of formats.entries()) {
                const item = menu.getByRole('menuitem').nth(index);
                assert.match(
                    await item.getAttribute('href'),
                    new RegExp(`/7/export/${format}$`),
                );
                assert.equal(await item.getAttribute('download'), '');
            }
            await page.waitForFunction(
                () =>
                    document.activeElement?.textContent ===
                    'Download HTML report',
            );
            await page.keyboard.press('End');
            await waitForFocus(menu.getByRole('menuitem').last());
            assert.equal(
                await menu
                    .getByRole('menuitem')
                    .last()
                    .evaluate((node) => node === document.activeElement),
                true,
            );
            await page.keyboard.press('Home');
            await waitForFocus(menu.getByRole('menuitem').first());
            await page.keyboard.press('ArrowDown');
            await waitForFocus(menu.getByRole('menuitem').nth(1));
            assert.equal(
                await menu
                    .getByRole('menuitem')
                    .nth(1)
                    .evaluate((node) => node === document.activeElement),
                true,
            );
            await page.keyboard.press('Escape');
            await menu.waitFor({ state: 'hidden' });
            await waitForFocus(trigger);
            assert.equal(
                await trigger.evaluate(
                    (node) => node === document.activeElement,
                ),
                true,
            );
            await page.keyboard.press('ArrowDown');
            await menu.waitFor();
            await waitForFocus(menu.getByRole('menuitem').first());
            await page.keyboard.press('Shift+Tab');
            await menu.waitFor({ state: 'hidden' });
            await waitForFocus(trigger);

            for (const [index, format] of formats.entries()) {
                await trigger.focus();
                await page.keyboard.press('Space');
                await menu.waitFor();
                await waitForFocus(menu.getByRole('menuitem').first());
                for (let step = 0; step < index; step++) {
                    await page.keyboard.press('ArrowDown');
                    await waitForFocus(
                        menu.getByRole('menuitem').nth(step + 1),
                    );
                }
                const downloaded = page.waitForEvent('download');
                await page.keyboard.press('Enter');
                const download = await downloaded;
                assert.equal(download.suggestedFilename(), `report.${format}`);
                assert.equal(await download.failure(), null);
                await menu.waitFor({ state: 'hidden' });
            }

            const share = page.getByRole('button', {
                name: 'Share report',
                exact: true,
            });
            if (['audit', 'governance', 'conformance'].includes(kind)) {
                assert.equal(
                    await share.evaluate(
                        (node) =>
                            node.previousElementSibling?.textContent ===
                                'Download report' &&
                            node.previousElementSibling.parentElement ===
                                node.parentElement,
                    ),
                    true,
                );
                const downloadBounds = await trigger.boundingBox();
                const shareBounds = await share.boundingBox();
                assert.equal(downloadBounds.y, shareBounds.y);
                await trigger.focus();
                await page.keyboard.press('ArrowDown');
                await menu.waitFor();
                await page.keyboard.press('Tab');
                await menu.waitFor({ state: 'hidden' });
                await waitForFocus(trigger);
                await page.keyboard.press('Tab');
                await waitForFocus(share);
                assert.equal(
                    await share.evaluate(
                        (node) => node === document.activeElement,
                    ),
                    true,
                );
                await page.keyboard.press('Enter');
                const dialog = page.getByRole('dialog', {
                    name: 'Share this report',
                });
                await dialog.waitFor();
                await page.keyboard.press('Escape');
                await dialog.waitFor({ state: 'hidden' });
                await waitForFocus(share);
                assert.equal(
                    await share.evaluate(
                        (node) => node === document.activeElement,
                    ),
                    true,
                );
            } else {
                assert.equal(await share.count(), 0);
            }

            await page.setViewportSize({ width: 320, height: 480 });
            await trigger.click();
            await menu.waitFor();
            assert.equal(
                await menu.evaluate((node) => {
                    const rect = node.getBoundingClientRect();
                    return (
                        rect.left >= 0 &&
                        rect.right <= innerWidth &&
                        rect.top >= 0 &&
                        rect.bottom <= innerHeight
                    );
                }),
                true,
            );
            assert.equal(
                await trigger.evaluate((node) => {
                    const rect = node.getBoundingClientRect();
                    return rect.left >= 0 && rect.right <= innerWidth;
                }),
                true,
            );
            await page.keyboard.press('Escape');
        }

        for (const kind of ['audit', 'governance', 'conformance']) {
            await page.goto(`${url}?page=${kind}&canShare=0`);
            await page
                .getByRole('button', { name: 'Download report', exact: true })
                .waitFor();
            assert.equal(
                await page
                    .getByRole('button', { name: 'Share report', exact: true })
                    .count(),
                0,
            );
            await page.goto(
                `${url}?page=${kind}&canCreate=0&status=${kind === 'conformance' ? 'draft' : 'processing'}`,
            );
            const share = page.getByRole('button', {
                name: 'Share report',
                exact: true,
            });
            await share.click();
            assert.equal(
                await page
                    .getByRole('button', {
                        name: 'Create share link',
                        exact: true,
                    })
                    .count(),
                0,
            );
            await page.keyboard.press('Escape');
            assert.equal(
                await page
                    .getByRole('button', {
                        name: 'Download report',
                        exact: true,
                    })
                    .count(),
                kind === 'conformance' ? 1 : 0,
            );
        }
        assert.deepEqual(errors, []);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});

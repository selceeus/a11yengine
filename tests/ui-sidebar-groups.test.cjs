const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { compile } = require('@tailwindcss/node');
const { Scanner } = require('@tailwindcss/oxide');
const { chromium } = require('../crawler/node_modules/playwright');

test('sidebar group disclosures retain independent state across navigation and reloads', async () => {
    const root = path.resolve(__dirname, '..');
    const scanner = new Scanner({ sources: [] });
    const candidates = scanner.scanFiles([
        'nav-main.tsx',
        'ui/sidebar.tsx',
        'ui/sheet.tsx',
    ].map((file) => ({
        content: fs.readFileSync(path.join(root, 'resources', 'js', 'components', file), 'utf8'),
        extension: 'tsx',
    })));
    const tailwind = await compile('@import "tailwindcss" source(none);', {
        base: root,
        onDependency() {},
    });
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import { usePage } from '@inertiajs/react';
                import { Globe, Users, ScanSearch, FileText, LayoutGrid } from 'lucide-react';
                import { NavMain } from './resources/js/components/nav-main';
                import { SidebarProvider, Sidebar, SidebarContent, SidebarTrigger } from './resources/js/components/ui/sidebar';
                const accountItems = [
                    { title: 'Properties', href: '/properties', icon: Globe },
                    { title: 'Team', href: '/team', icon: Users },
                ];
                const scanningItems = [
                    { title: 'Scans', href: '/scans', icon: ScanSearch },
                ];
                const auditItems = [
                    { title: 'Audit Dashboard', href: '/audits/dashboard', icon: LayoutGrid },
                    { title: 'Audit Reports', href: '/audits', icon: FileText },
                ];
                const allItems = [...accountItems, ...scanningItems, ...auditItems];
                function Navigation() {
                    const { url } = usePage();
                    return (
                        <nav key={url} aria-label="Primary">
                            <NavMain label="Account & Access" items={accountItems} matchItems={allItems} />
                            <NavMain label="Scanning & Issues" items={scanningItems} matchItems={allItems} />
                            <NavMain label="Auditing" items={auditItems} matchItems={allItems} />
                        </nav>
                    );
                }
                createRoot(document.getElementById('root')).render(
                    <SidebarProvider>
                        <Sidebar collapsible="icon">
                            <SidebarContent>
                                <Navigation />
                            </SidebarContent>
                        </Sidebar>
                        <main><SidebarTrigger /></main>
                    </SidebarProvider>
                );
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [{
            name: 'mock-inertia-navigation',
            setup(build) {
                build.onResolve({ filter: /^@inertiajs\/react$/ }, () => ({
                    path: 'inertia', namespace: 'test',
                }));
                build.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
                    resolveDir: root,
                    loader: 'jsx',
                    contents: `
                        import React, { useSyncExternalStore } from 'react';
                        const subscribe = (notify) => {
                            window.addEventListener('popstate', notify);
                            return () => window.removeEventListener('popstate', notify);
                        };
                        export function usePage() {
                            const url = useSyncExternalStore(subscribe, () => location.pathname);
                            return { url };
                        }
                        export function Link({ href, prefetch, children, ...props }) {
                            return <a {...props} href={href} onClick={(event) => {
                                event.preventDefault();
                                history.pushState({}, '', href);
                                window.dispatchEvent(new PopStateEvent('popstate'));
                            }}>{children}</a>;
                        }
                    `,
                }));
            },
        }],
        alias: { '@': path.join(root, 'resources', 'js') },
        bundle: true,
        write: false,
        format: 'iife',
    });
    const css = tailwind.build(candidates);
    const server = http.createServer((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(`<html lang="en"><head><title>Sidebar groups test</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text}</script></body></html>`);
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
        const account = page.getByRole('button', { name: 'Account & Access', exact: true });
        const scanning = page.getByRole('button', { name: 'Scanning & Issues', exact: true });
        const properties = page.getByRole('link', { name: 'Properties', exact: true });
        const team = page.getByRole('link', { name: 'Team', exact: true });
        const scans = page.getByRole('link', { name: 'Scans', exact: true });
        await account.waitFor();
        assert.equal(await account.getAttribute('aria-expanded'), 'true');
        const accountContent = await account.getAttribute('aria-controls');
        assert.notEqual(accountContent, await scanning.getAttribute('aria-controls'));
        assert.equal(await properties.evaluate((node, id) => node.closest('[id]').id === id, accountContent), true);
        const box = await account.boundingBox();
        assert.ok(box.width >= 24 && box.height >= 24);
        await account.focus();
        await page.keyboard.press('Enter');
        await properties.waitFor({ state: 'hidden' });
        assert.equal(await account.getAttribute('aria-expanded'), 'false');
        await page.keyboard.press('Tab');
        assert.equal(await scanning.evaluate((node) => node === document.activeElement), true);
        await account.focus();
        await page.keyboard.press('Space');
        await properties.waitFor();
        await page.keyboard.press('Tab');
        assert.equal(await properties.evaluate((node) => node === document.activeElement), true);
        await page.keyboard.press('Enter');
        await page.waitForURL('**/properties');
        assert.equal(await account.getAttribute('aria-expanded'), 'true');
        assert.equal(await properties.getAttribute('aria-current'), 'page');
        assert.equal(await team.isVisible(), true);
        await scanning.click();
        await scans.waitFor({ state: 'hidden' });
        const previousGroup = await scanning.elementHandle();
        await team.click();
        await page.waitForURL('**/team');
        assert.equal(await previousGroup.evaluate((node) => node.isConnected), false);
        assert.equal(await account.getAttribute('aria-expanded'), 'true');
        assert.equal(await scanning.getAttribute('aria-expanded'), 'false');
        await page.reload();
        await account.waitFor();
        assert.equal(await account.getAttribute('aria-expanded'), 'true');
        assert.equal(await scanning.getAttribute('aria-expanded'), 'false');
        await scans.waitFor({ state: 'hidden' });
        await account.focus();
        await page.keyboard.press('Tab');
        assert.equal(await properties.evaluate((node) => node === document.activeElement), true);

        await account.click();
        await scanning.click();
        await scans.click();
        await page.waitForURL('**/scans');
        assert.equal(await account.getAttribute('aria-expanded'), 'false');
        assert.equal(await scanning.getAttribute('aria-expanded'), 'true');
        await properties.waitFor({ state: 'hidden' });
        await account.focus();
        await page.keyboard.press('Tab');
        assert.equal(await scanning.evaluate((node) => node === document.activeElement), true);
        await page.goBack();
        await page.waitForURL('**/team');
        assert.equal(await account.getAttribute('aria-expanded'), 'false');
        assert.equal(await scanning.getAttribute('aria-expanded'), 'true');
        await account.click();
        await scanning.click();

        await page.getByRole('button', { name: 'Toggle Sidebar', exact: true }).click();
        await account.waitFor({ state: 'hidden' });
        await scans.waitFor();
        assert.equal(await page.locator('[data-sidebar="group-label"] button, button[data-sidebar="group-label"]').count(), 0);
        await page.getByRole('button', { name: 'Toggle Sidebar', exact: true }).click();
        await scanning.waitFor();
        assert.equal(await scanning.getAttribute('aria-expanded'), 'false');
        assert.equal(await account.getAttribute('aria-expanded'), 'true');
        await scans.waitFor({ state: 'hidden' });
        await page.reload();
        await scanning.waitFor();
        assert.equal(await scanning.getAttribute('aria-expanded'), 'false');
        assert.equal(await account.getAttribute('aria-expanded'), 'true');

        await page.setViewportSize({ width: 320, height: 800 });
        await page.getByRole('button', { name: 'Toggle Sidebar', exact: true }).click();
        await account.waitFor();
        await account.click();
        await properties.waitFor({ state: 'hidden' });
        await account.click();
        await properties.click();
        await page.waitForURL('**/properties');
        assert.equal(await account.getAttribute('aria-expanded'), 'true');
        assert.equal(await team.isVisible(), true);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

        await page.setViewportSize({ width: 1280, height: 900 });
        const auditDashboard = page.getByRole('link', { name: 'Audit Dashboard', exact: true });
        const auditReports = page.getByRole('link', { name: 'Audit Reports', exact: true });
        const activeState = (link) => link.evaluate((node) => [
            node.getAttribute('data-active'),
            node.getAttribute('aria-current'),
        ]);
        const visit = async (pathname) => {
            await page.evaluate((nextPath) => {
                history.pushState({}, '', nextPath);
                window.dispatchEvent(new PopStateEvent('popstate'));
            }, pathname);
            await page.waitForURL(`**${pathname}`);
        };
        await visit('/audits/11');
        assert.deepEqual(await activeState(auditReports), ['true', 'true']);
        assert.deepEqual(await activeState(auditDashboard), ['false', null]);
        assert.equal(await page.locator('[data-sidebar="menu-button"][data-active="true"]').count(), 1);
        await visit('/audits/11/export/pdf/');
        assert.deepEqual(await activeState(auditReports), ['true', 'true']);
        await visit('/audits/dashboard');
        assert.deepEqual(await activeState(auditDashboard), ['true', 'page']);
        assert.deepEqual(await activeState(auditReports), ['false', null]);
        await visit('/audits');
        assert.deepEqual(await activeState(auditReports), ['true', 'page']);
        await visit('/audits-archive');
        assert.equal(await page.locator('[data-sidebar="menu-button"][data-active="true"]').count(), 0);
        assert.equal(await page.locator('[aria-current]').count(), 0);
        await visit('/properties/5/edit');
        assert.deepEqual(await activeState(properties), ['true', 'true']);

        const storageErrors = [];
        page.on('console', (message) => {
            if (message.type() === 'error') {
                storageErrors.push(message.text());
            }
        });
        await page.addInitScript(() => {
            Object.defineProperty(window, 'sessionStorage', {
                get() {
                    throw new DOMException('Storage is blocked', 'SecurityError');
                },
            });
        });
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.reload();
        await account.waitFor();
        assert.equal(await account.getAttribute('aria-expanded'), 'true');
        await account.click();
        await properties.waitFor({ state: 'hidden' });
        await account.click();
        await properties.waitFor();
        assert.ok(storageErrors.some((message) => message.includes('Unable to restore sidebar group state.')));
        assert.ok(storageErrors.some((message) => message.includes('Unable to save sidebar group state.')));
        assert.deepEqual(errors, []);
    } finally {
        await browser?.close();
        await new Promise((resolve) => server.close(resolve));
    }
});

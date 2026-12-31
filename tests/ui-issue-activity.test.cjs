const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('issue history explains WordPress attribution without guessing an unknown actor', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import IssueActivityLog from './resources/js/components/IssueActivityLog';
                createRoot(document.getElementById('root')).render(<IssueActivityLog
                    issue={{id: 1, rule_key: 'test'}}
                    teamMembers={[]}
                    activities={[
                        {id: 1, type: 'status_change', metadata: {from: 'open', to: 'resolved'}, user: null, body: null, created_at: '2026-01-01T00:00:00Z'},
                        {id: 2, type: 'status_change', metadata: {from: 'resolved', to: 'open'}, user: {id: 1, name: 'Editor'}, body: null, created_at: '2026-01-02T00:00:00Z'}
                    ]}
                />);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [{
            name: 'mock-inertia',
            setup(build) {
                build.onResolve({ filter: /^@inertiajs\/react$/ }, () => ({ path: 'inertia', namespace: 'test' }));
                build.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
                    contents: 'export function useForm(data) { return { data, errors: {}, processing: false, setData() {}, post() {}, reset() {} }; }',
                    loader: 'js',
                }));
            },
        }],
        alias: { '@': path.join(root, 'resources', 'js') },
        bundle: true,
        write: false,
        format: 'iife',
    });

    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await page.setContent('<!doctype html><html lang="en"><title>Activity test</title><body><div id="root"></div></body></html>');
        await page.addScriptTag({ content: bundle.outputFiles[0].text });
        const trigger = page.getByRole('button', { name: /Activity/ });
        await trigger.click();
        const dialog = page.getByRole('dialog', { name: 'Activity log' });
        await dialog.waitFor();
        assert.match(await dialog.getAttribute('aria-describedby'), /\S/);
        assert.match(await dialog.textContent(), /WordPress status changes are recorded under the API key[\s\S]*not the individual WordPress user/);
        assert.match(await dialog.textContent(), /Unknown actor changed status from "Open" to "Resolved"/);
        assert.match(await dialog.textContent(), /Editor changed status from "Resolved" to "Open"/);
        await page.keyboard.press('Escape');
        assert.equal(await dialog.count(), 0);
        assert.equal(await trigger.evaluate(element => document.activeElement === element), true);
    } finally {
        await browser.close();
    }
});

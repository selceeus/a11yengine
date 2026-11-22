const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('mention suggestions support keyboard and pointer selection', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React, { useState } from 'react';
                import { createRoot } from 'react-dom/client';
                import MentionTextarea from './resources/js/components/MentionTextarea';
                function App() {
                    const [value, setValue] = useState('');
                    return <><label htmlFor="comment">Comment</label><MentionTextarea
                        id="comment" value={value} onChange={setValue}
                        teamMembers={[{id: 1, name: 'Alice Adams'}, {id: 2, name: 'Bob Brown'}]} /></>;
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
        response.end(`<div id="root"></div><script>${bundle.outputFiles[0].text}</script>`);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        const input = page.getByLabel('Comment');
        await input.fill('@');
        await input.press('ArrowDown');
        assert.equal(await page.getByRole('option', { name: '@Bob Brown' }).getAttribute('aria-selected'), 'true');
        await input.press('Enter');
        assert.equal(await input.inputValue(), '@Bob ');
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));

        await input.fill('@');
        assert.equal(await input.inputValue(), '@');
        await page.getByRole('option', { name: '@Bob Brown' }).click();
        assert.equal(await input.inputValue(), '@Bob ');
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));

        await input.fill('@');
        await input.press('Shift+Enter');
        assert.equal(await input.inputValue(), '@\n');
    } finally {
        if (browser) {
            await browser.close();
        }
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
});

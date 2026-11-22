const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('avatar cropping supports keyboard and non-drag pointer movement and restores focus', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import AvatarUploader from './resources/js/components/avatar-uploader';
                createRoot(document.getElementById('root')).render(<AvatarUploader />);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [
            {
                name: 'mock-inertia',
                setup(build) {
                    build.onResolve({ filter: /^@inertiajs\/react$/ }, () => ({
                        path: 'inertia',
                        namespace: 'test',
                    }));
                    build.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
                        contents:
                            "export const usePage = () => ({props: {auth: {user: {name: 'Test User', avatar: null}}}}); export const router = {post() {}, delete() {}};",
                        loader: 'js',
                    }));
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
            `<style>.relative{position:relative}.h-72{height:288px}.w-full{width:100%}</style><div id="root"></div><script>${bundle.outputFiles[0].text}</script>`,
        );
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        const image = await page.evaluate(() => {
            const canvas = document.createElement('canvas');
            canvas.width = 400;
            canvas.height = 200;
            return canvas.toDataURL('image/png').split(',')[1];
        });
        const upload = page.getByRole('button', {
            name: 'Upload photo',
            exact: true,
        });
        const [chooser] = await Promise.all([
            page.waitForEvent('filechooser'),
            upload.click(),
        ]);
        await chooser.setFiles({
            name: 'photo.png',
            mimeType: 'image/png',
            buffer: Buffer.from(image, 'base64'),
        });
        const dialog = page.getByRole('dialog', { name: 'Crop your photo' });
        const crop = dialog.getByRole('group', { name: 'Photo crop area' });
        const status = dialog.getByRole('status');
        await crop.waitFor();
        await page.getByRole('slider', { name: 'Zoom' }).focus();
        await page.keyboard.press('End');
        await crop.focus();
        const before = await status.textContent();
        await crop.press('ArrowRight');
        await page.waitForFunction(
            (text) =>
                document.querySelector('[role="status"]').textContent !== text,
            before,
        );
        const afterKeyboard = await status.textContent();
        await dialog.getByRole('button', { name: 'Move right' }).click();
        await page.waitForFunction(
            (text) =>
                document.querySelector('[role="status"]').textContent !== text,
            afterKeyboard,
        );
        await dialog.getByRole('button', { name: 'Cancel' }).click();
        await dialog.waitFor({ state: 'hidden' });
        await page.waitForFunction(
            () =>
                document.activeElement?.textContent?.trim() === 'Upload photo',
        );
        assert.equal(
            await upload.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});

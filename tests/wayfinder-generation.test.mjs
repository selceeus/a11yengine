import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { cwd } from 'node:process';
import { test } from 'node:test';
import { wayfinder } from '@laravel/vite-plugin-wayfinder';
import ts from 'typescript';

test('overlapping Wayfinder hooks generate valid controller and route imports', async () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'a11yengine-wayfinder-'));
    try {
        const plugin = wayfinder({ formVariants: true, path: directory });
        const context = {
            info() {},
            error(message) {
                throw new Error(message);
            },
        };
        const update = {
            file: path.resolve(
                'app',
                'Http',
                'Controllers',
                'AuditController.php',
            ),
            server: { config: { root: cwd() } },
        };

        await Promise.all([
            plugin.buildStart.call(context),
            plugin.handleHotUpdate.call(context, update),
            plugin.handleHotUpdate.call(context, update),
        ]);

        const controller = readFileSync(
            path.join(
                directory,
                'actions',
                'App',
                'Http',
                'Controllers',
                'AuditController.ts',
            ),
            'utf8',
        );
        assert.equal(controller.match(/^import \{ queryParams,/gm)?.length, 1);
        assert.ok(controller.includes('index.form = indexForm'));

        const files = ts.sys.readDirectory(directory, ['.ts']);
        const program = ts.createProgram(files, {
            noEmit: true,
            strict: true,
            skipLibCheck: true,
            target: ts.ScriptTarget.ESNext,
            module: ts.ModuleKind.ESNext,
            moduleResolution: ts.ModuleResolutionKind.Bundler,
        });
        const errors = ts
            .getPreEmitDiagnostics(program)
            .map((diagnostic) =>
                ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
            );
        assert.deepEqual(errors, []);
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});

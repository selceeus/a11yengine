const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const typescript = require('typescript');

const filename = path.resolve(__dirname, '..', 'resources', 'js', 'components', 'StatCard.tsx');
const source = fs.readFileSync(filename, 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
    },
}).outputText;
const statCardModule = new Module(filename, module);
statCardModule.filename = filename;
statCardModule.paths = Module._nodeModulePaths(path.dirname(filename));
statCardModule._compile(compiled, filename);
const { StatCard } = statCardModule.exports;

test('stat cards preserve description list semantics, styles, and values', () => {
    for (const capitalize of [undefined, false]) {
        const markup = renderToStaticMarkup(React.createElement('dl', null,
            React.createElement(StatCard, { label: 'Open Issues', value: '0', capitalize }),
        ));

        assert.equal(markup, '<dl><div class="rounded border bg-card p-4"><dt class="text-xs text-muted-foreground">Open Issues</dt><dd class="mt-1 font-medium">0</dd></div></dl>');
    }
});

test('capitalize adds a class without changing the value', () => {
    const markup = renderToStaticMarkup(React.createElement('dl', null,
        React.createElement(StatCard, { label: 'Status', value: 'in progress', capitalize: true }),
    ));

    assert.equal(markup, '<dl><div class="rounded border bg-card p-4"><dt class="text-xs text-muted-foreground">Status</dt><dd class="mt-1 font-medium capitalize">in progress</dd></div></dl>');
});

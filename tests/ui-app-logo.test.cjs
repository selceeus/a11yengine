const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const typescript = require('typescript');

const filename = path.resolve(__dirname, '..', 'resources', 'js', 'components', 'app-logo.tsx');
const source = fs.readFileSync(filename, 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
    },
}).outputText;
const logoModule = new Module(filename, module);
logoModule.filename = filename;
logoModule.paths = Module._nodeModulePaths(path.dirname(filename));
logoModule._compile(compiled, filename);
const AppLogo = logoModule.exports.default;

test('app logo preserves SVG clipping without React DOM property warnings', (context) => {
    const errors = context.mock.method(console, 'error', () => {});
    const markup = renderToStaticMarkup(React.createElement(AppLogo));

    assert.match(markup, /<g clip-path="url\(#clip0_395_1140\)">/);
    assert.match(markup, /<clipPath id="clip0_395_1140">/);
    assert.deepEqual(errors.mock.calls, []);
});

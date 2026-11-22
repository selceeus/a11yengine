const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const typescript = require('typescript');

const filename = path.resolve(__dirname, '..', 'resources', 'js', 'components', 'heading.tsx');
const source = fs.readFileSync(filename, 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
    },
}).outputText;
const headingModule = new Module(filename, module);
headingModule.filename = filename;
headingModule.paths = Module._nodeModulePaths(path.dirname(filename));
headingModule._compile(compiled, filename);
const Heading = headingModule.exports.default;

test('page headings can use level one without changing their text', () => {
    const markup = renderToStaticMarkup(React.createElement(Heading, {
        title: 'Add team member',
        level: 1,
    }));

    assert.match(markup, /<h1\b[^>]*>Add team member<\/h1>/);
});

test('section headings retain the existing default level', () => {
    const markup = renderToStaticMarkup(React.createElement(Heading, {
        title: 'Profile',
        variant: 'small',
    }));

    assert.match(markup, /<h2\b[^>]*>Profile<\/h2>/);
});

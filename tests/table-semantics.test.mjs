import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const pages = [
    ['organizations', 'resources/js/pages/organizations/show.tsx', 2],
    ['properties', 'resources/js/pages/properties/show.tsx', 1],
    ['issues', 'resources/js/pages/issues/show.tsx', 1],
    [
        'access reviews',
        'resources/js/pages/settings/access-reviews/show.tsx',
        1,
    ],
];

function descendants(node, predicate) {
    const matches = [];
    function visit(child) {
        if (predicate(child)) matches.push(child);
        ts.forEachChild(child, visit);
    }
    visit(node);
    return matches;
}

function tagName(element) {
    return element.openingElement.tagName.getText();
}

function attribute(element, name) {
    return element.openingElement.attributes.properties.find(
        (property) =>
            ts.isJsxAttribute(property) && property.name.getText() === name,
    )?.initializer;
}

function hasText(element) {
    return (
        descendants(
            element,
            (node) => ts.isJsxText(node) && node.getText().trim().length > 0,
        ).length > 0
    );
}

for (const [page, path, expectedCount] of pages) {
    test(`${page} tables have captions and scoped, named column headers`, () => {
        const source = ts.createSourceFile(
            path,
            readFileSync(path, 'utf8'),
            ts.ScriptTarget.Latest,
            true,
            ts.ScriptKind.TSX,
        );
        const tables = descendants(
            source,
            (node) =>
                ts.isJsxElement(node) &&
                ['table', 'Table'].includes(tagName(node)),
        );
        assert.equal(tables.length, expectedCount);

        for (const table of tables) {
            const captions = table.children.filter(
                (child) =>
                    ts.isJsxElement(child) &&
                    ['caption', 'TableCaption'].includes(tagName(child)),
            );
            assert.equal(captions.length, 1);
            assert.ok(hasText(captions[0]), 'caption must have a name');

            const headers = descendants(
                table,
                (node) =>
                    ts.isJsxElement(node) &&
                    ['th', 'TableHead'].includes(tagName(node)) &&
                    attribute(node, 'scope')?.getText() !== '"row"',
            );
            assert.ok(headers.length > 0);
            for (const header of headers) {
                assert.equal(attribute(header, 'scope')?.getText(), '"col"');
                assert.ok(hasText(header), 'column header must have a name');
            }
        }
    });
}

'use strict';

const { chromium } = require('playwright');
const { executeJourneyAction } = require('../journeyActions');

jest.setTimeout(30000);

const fixtureUrl = 'https://journey.example.test/form';
const fixture = `
    <!doctype html>
    <html lang="en">
    <head><title>Journey fixture</title></head>
    <body>
        <button id="open" type="button">Open form</button>
        <form id="form" hidden novalidate>
            <label for="name">Name</label>
            <input id="name" name="name">
            <label for="choice">Choice</label>
            <select id="choice"><option value="one">One</option><option value="two">Two</option></select>
            <label><input id="agree" type="checkbox"> Agree</label>
            <button type="submit">Submit</button>
        </form>
        <p id="error" hidden>Enter a name.</p>
        <p id="submitted" hidden>Submitted.</p>
        <button id="keyboard" type="button">Keyboard</button>
        <script>
            document.querySelector('#open').addEventListener('click', () => {
                document.querySelector('#form').hidden = false;
            });
            document.querySelector('#form').addEventListener('submit', (event) => {
                event.preventDefault();
                document.querySelector('#error').hidden = Boolean(document.querySelector('#name').value);
                document.querySelector('#submitted').hidden = !document.querySelector('#name').value;
            });
            document.querySelector('#keyboard').addEventListener('keydown', (event) => {
                if (event.key === 'Enter') event.target.dataset.pressed = 'true';
            });
        </script>
    </body>
    </html>
`;

let browser;
let context;
let page;

beforeAll(async () => {
    browser = await chromium.launch({ headless: true });
});

beforeEach(async () => {
    context = await browser.newContext();
    page = await context.newPage();
    await page.route(fixtureUrl, (route) => route.fulfill({ contentType: 'text/html', body: fixture }));
});

afterEach(async () => {
    await context.close();
});

afterAll(async () => {
    await browser.close();
});

test('executes actions in order on one page and preserves the form state', async () => {
    const response = await executeJourneyAction(page, { action: 'visit', url: fixtureUrl }, 3000);
    await executeJourneyAction(page, { action: 'click', selector: '#open' }, 3000);
    await executeJourneyAction(page, { action: 'wait_for', selector: '#form' }, 3000);
    await executeJourneyAction(page, { action: 'fill', selector: '#name', value: 'Taylor' }, 3000);
    await executeJourneyAction(page, { action: 'select', selector: '#choice', value: 'two' }, 3000);
    await executeJourneyAction(page, { action: 'check', selector: '#agree' }, 3000);
    await executeJourneyAction(page, { action: 'press', selector: '#keyboard', value: 'Enter' }, 3000);

    expect(response.status()).toBe(200);
    expect(await page.locator('#name').inputValue()).toBe('Taylor');
    expect(await page.locator('#choice').inputValue()).toBe('two');
    expect(await page.locator('#agree').isChecked()).toBe(true);
    expect(await page.locator('#keyboard').getAttribute('data-pressed')).toBe('true');

    await executeJourneyAction(page, { action: 'check', selector: '#agree', value: 'false' }, 3000);
    expect(await page.locator('#agree').isChecked()).toBe(false);
});

test('submits an empty form and leaves its validation state available for an audit', async () => {
    await executeJourneyAction(page, { action: 'visit', url: fixtureUrl }, 3000);
    await executeJourneyAction(page, { action: 'click', selector: '#open' }, 3000);
    await executeJourneyAction(page, { action: 'fill', selector: '#name', value: '' }, 3000);
    await page.locator('#form').evaluate((form) => {
        for (const name of ['action', 'method', 'requestSubmit']) {
            const input = document.createElement('input');
            input.name = name;
            form.append(input);
        }
    });
    const listeners = page.listenerCount('framenavigated');
    await executeJourneyAction(page, { action: 'submit', selector: '#form' }, 3000);
    await executeJourneyAction(page, { action: 'wait_for', selector: '#error' }, 3000);

    expect(await page.locator('#error').textContent()).toBe('Enter a name.');
    expect(await page.locator('#submitted').isVisible()).toBe(false);
    expect(page.listenerCount('framenavigated')).toBe(listeners);
});

test('preserves native constraint validation when submitting a form', async () => {
    await executeJourneyAction(page, { action: 'visit', url: fixtureUrl }, 3000);
    await executeJourneyAction(page, { action: 'click', selector: '#open' }, 3000);
    await page.locator('#form').evaluate((form) => {
        form.noValidate = false;
        const name = form.querySelector('#name');
        name.required = true;
        name.addEventListener('invalid', () => { form.dataset.invalid = 'true'; });
    });

    await executeJourneyAction(page, { action: 'submit', selector: '#form' }, 3000);

    expect(await page.locator('#form').getAttribute('data-invalid')).toBe('true');
    expect(await page.locator('#submitted').isVisible()).toBe(false);
});

test('submits forms that navigate to another page', async () => {
    await page.route('https://journey.example.test/complete**', (route) =>
        route.fulfill({ contentType: 'text/html', body: '<title>Complete</title><p>Complete</p>' }),
    );
    await executeJourneyAction(page, { action: 'visit', url: fixtureUrl }, 3000);
    await executeJourneyAction(page, { action: 'click', selector: '#open' }, 3000);
    await page.locator('#form').evaluate((form) => {
        const replacement = form.cloneNode(true);
        replacement.action = '/complete';
        form.replaceWith(replacement);
    });

    const listeners = page.listenerCount('framenavigated');
    await executeJourneyAction(page, { action: 'submit', selector: '#form' }, 3000);

    expect(page.url()).toContain('/complete');
    expect(await page.title()).toBe('Complete');
    expect(page.listenerCount('framenavigated')).toBe(listeners);
});

test('rejects invalid actions and a submit target that is not a form', async () => {
    await executeJourneyAction(page, { action: 'visit', url: fixtureUrl }, 3000);

    await expect(executeJourneyAction(page, { action: 'unknown' }, 3000))
        .rejects.toThrow('Journey action is unsupported.');
    await expect(executeJourneyAction(page, { action: 'fill', selector: '#name' }, 3000))
        .rejects.toThrow('A fill action requires a value.');
    await expect(executeJourneyAction(page, { action: 'check', selector: '#agree', value: 'yes' }, 3000))
        .rejects.toThrow('A check action requires a true or false value.');
    await expect(executeJourneyAction(page, { action: 'submit', selector: '#open' }, 3000))
        .rejects.toThrow('A submit action must target a form.');

    await page.locator('#form').evaluate((form) => form.setAttribute('target', '_blank'));
    await expect(executeJourneyAction(page, { action: 'submit', selector: '#form' }, 3000))
        .rejects.toThrow('A submit action must stay in the current page and use HTTP or HTTPS.');
});

test('reports timeouts without exposing sensitive input or selector text', async () => {
    await executeJourneyAction(page, { action: 'visit', url: fixtureUrl }, 3000);

    const error = await executeJourneyAction(page, {
        action: 'fill',
        selector: '#private-secret-selector',
        value: 'private-secret-value',
    }, 100).catch((failure) => failure);

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('Journey fill action timed out after 100ms.');
    expect(error.message).not.toContain('private-secret');
    expect(error.stack).not.toContain('private-secret');
});

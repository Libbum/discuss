import { test } from 'node:test';
import assert from 'node:assert/strict';

// Both flags are read once at import, so set them before loading render.js.
process.env.MARKDOWN_MATH = 'true';
process.env.MARKDOWN_HIGHLIGHT = 'true';
const { renderMarkdown } = await import('../src/lib/render.js');

// --- Math (MARKDOWN_MATH) ---

test('renders inline math as MathML', () => {
    const out = renderMarkdown('Euler: $e^{i\\pi} + 1 = 0$');
    assert.match(out, /<math xmlns="http:\/\/www\.w3\.org\/1998\/Math\/MathML">/);
    assert.match(out, /<msup><mi>e<\/mi>/);
});

test('renders display math as block MathML', () => {
    const out = renderMarkdown('$$\\frac{a}{b}$$');
    assert.match(out, /<math [^>]*display="block"/);
    assert.match(out, /<mfrac>/);
});

test('math is parsed before emphasis', () => {
    const out = renderMarkdown('$a_1 * b_2 * c_3$');
    assert.doesNotMatch(out, /<em>/);
    assert.equal(out.match(/<msub>/g).length, 3);
});

test('keeps the TeX source as an annotation', () => {
    assert.match(renderMarkdown('$x^2$'), /<annotation encoding="application\/x-tex">x\^2<\/annotation>/);
});

test('invalid TeX falls back to its source instead of throwing', () => {
    const out = renderMarkdown('$\\frac{1}{$');
    assert.doesNotMatch(out, /<math/);
    assert.match(out, /\\frac\{1\}\{/);
});

for (const cmd of ['\\href{javascript:alert(1)}{click}', '\\url{javascript:alert(1)}', '\\htmlClass{x}{y}']) {
    test(`untrusted TeX command ${cmd.split('{')[0]} produces no link or class`, () => {
        const out = renderMarkdown(`$${cmd}$`);
        assert.doesNotMatch(out, /href=|class=|<a /);
    });
}

test('strips href from raw MathML', () => {
    const out = renderMarkdown('<math href="javascript:alert(1)"><mi>x</mi></math>');
    assert.doesNotMatch(out, /javascript/);
    assert.match(out, /<math><mi>x<\/mi><\/math>/);
});

test('strips style and event attributes from raw MathML', () => {
    const out = renderMarkdown('<math><mi style="color:red" onclick="alert(1)">x</mi></math>');
    assert.doesNotMatch(out, /style=|onclick/);
});

// --- Code highlighting (MARKDOWN_HIGHLIGHT) ---

test('highlights fenced code with a known language', () => {
    const out = renderMarkdown('```js\nconst x = 1;\n```');
    assert.match(out, /<code class="language-js">/);
    assert.match(out, /<span class="hljs-keyword">const<\/span>/);
});

test('unknown language renders as escaped plain code', () => {
    const out = renderMarkdown('```nosuchlang\n<b>not bold</b>\n```');
    assert.doesNotMatch(out, /hljs-/);
    assert.match(out, /&lt;b&gt;not bold&lt;\/b&gt;/);
});

test('fenced code without a language is not highlighted', () => {
    assert.doesNotMatch(renderMarkdown('```\nconst x = 1;\n```'), /hljs-/);
});

test('raw spans keep only hljs-* classes', () => {
    const out = renderMarkdown('<span class="evil hljs-keyword" onclick="alert(1)">x</span>');
    assert.match(out, /<span class="hljs-keyword">x<\/span>/);
    assert.doesNotMatch(out, /evil|onclick/);
});

test('raw span without classes passes as a bare span', () => {
    assert.match(renderMarkdown('<span style="color:red">x</span>'), /<span>x<\/span>/);
});

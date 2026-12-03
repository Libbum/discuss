import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown, formattingFor } from '../src/lib/render.js';

// --- Markdown rendering ---

test('renders bold text', () => {
    assert.match(renderMarkdown('**hello**'), /<strong>hello<\/strong>/);
});

test('renders italic text', () => {
    assert.match(renderMarkdown('_hello_'), /<em>hello<\/em>/);
});

test('renders inline code', () => {
    assert.match(renderMarkdown('`code`'), /<code>code<\/code>/);
});

test('renders code block', () => {
    const out = renderMarkdown('```\nconst x = 1;\n```');
    assert.match(out, /<pre><code>/);
});

test('renders unordered list', () => {
    const out = renderMarkdown('- item one\n- item two');
    assert.match(out, /<ul>/);
    assert.match(out, /<li>item one<\/li>/);
});

test('renders ordered list', () => {
    const out = renderMarkdown('1. first\n2. second');
    assert.match(out, /<ol>/);
    assert.match(out, /<li>first<\/li>/);
});

test('renders blockquote', () => {
    assert.match(renderMarkdown('> quote'), /<blockquote>/);
});

test('renders strikethrough', () => {
    assert.match(renderMarkdown('~~del~~'), /<s>del<\/s>/);
});

test('renders links with nofollow and target blank', () => {
    const out = renderMarkdown('[click](https://example.com)');
    assert.match(out, /rel="nofollow noopener"/);
    assert.match(out, /target="_blank"/);
    assert.match(out, /href="https:\/\/example\.com"/);
});

// --- XSS sanitization ---

test('strips script tags', () => {
    const out = renderMarkdown('<script>alert(1)</script>');
    assert.doesNotMatch(out, /<script>/);
    assert.doesNotMatch(out, /alert\(1\)/);
});

test('strips onclick attributes', () => {
    const out = renderMarkdown('<p onclick="alert(1)">hi</p>');
    assert.doesNotMatch(out, /onclick/);
});

test('strips iframe', () => {
    const out = renderMarkdown('<iframe src="https://evil.com"></iframe>');
    assert.doesNotMatch(out, /<iframe/);
});

test('strips img tags', () => {
    const out = renderMarkdown('<img src="x" onerror="alert(1)">');
    assert.doesNotMatch(out, /<img/);
});

test('strips javascript: href — rendered as plain text, not a live link', () => {
    const out = renderMarkdown('[xss](javascript:alert(1))');
    // markdown-it renders this as a link but sanitize-html strips the href leaving just the text
    assert.doesNotMatch(out, /<a[^>]+href="javascript:/);
});

test('strips style attributes', () => {
    const out = renderMarkdown('<p style="color:red">hi</p>');
    assert.doesNotMatch(out, /style=/);
});

test('strips div tags', () => {
    const out = renderMarkdown('<div>content</div>');
    assert.doesNotMatch(out, /<div/);
});

test('allows abbr with title', () => {
    const out = renderMarkdown('<abbr title="HyperText">HTML</abbr>');
    assert.match(out, /<abbr title="HyperText">HTML<\/abbr>/);
});

test('allows kbd tag', () => {
    const out = renderMarkdown('<kbd>Ctrl+C</kbd>');
    assert.match(out, /<kbd>Ctrl\+C<\/kbd>/);
});

test('empty string returns empty or whitespace', () => {
    const out = renderMarkdown('');
    assert.equal(out.trim(), '');
});

test('plain text is wrapped in paragraph', () => {
    assert.match(renderMarkdown('hello world'), /<p>hello world<\/p>/);
});

// --- Math and highlighting off (the default) ---

test('leaves $...$ as text when math is off', () => {
    const out = renderMarkdown('$x^2$');
    assert.doesNotMatch(out, /<math/);
    assert.match(out, /\$x\^2\$/);
});

test('does not highlight fenced code when highlighting is off', () => {
    const out = renderMarkdown('```js\nconst x = 1;\n```');
    assert.doesNotMatch(out, /hljs-|<span/);
    assert.match(out, /<pre><code>const x = 1;/);
});

const BOTH = { math: true, highlight: true };

// --- Math (domain setting: markdown_math) ---

test('renders inline math as MathML', () => {
    const out = renderMarkdown('Euler: $e^{i\\pi} + 1 = 0$', BOTH);
    assert.match(out, /<math xmlns="http:\/\/www\.w3\.org\/1998\/Math\/MathML">/);
    assert.match(out, /<msup><mi>e<\/mi>/);
});

test('renders display math as block MathML', () => {
    const out = renderMarkdown('$$\\frac{a}{b}$$', BOTH);
    assert.match(out, /<math [^>]*display="block"/);
    assert.match(out, /<mfrac>/);
});

test('math is parsed before emphasis', () => {
    const out = renderMarkdown('$a_1 * b_2 * c_3$', BOTH);
    assert.doesNotMatch(out, /<em>/);
    assert.equal(out.match(/<msub>/g).length, 3);
});

test('keeps the TeX source as an annotation', () => {
    assert.match(renderMarkdown('$x^2$', BOTH), /<annotation encoding="application\/x-tex">x\^2<\/annotation>/);
});

test('invalid TeX falls back to its source instead of throwing', () => {
    const out = renderMarkdown('$\\frac{1}{$', BOTH);
    assert.doesNotMatch(out, /<math/);
    assert.match(out, /\\frac\{1\}\{/);
});

for (const cmd of ['\\href{javascript:alert(1)}{click}', '\\url{javascript:alert(1)}', '\\htmlClass{x}{y}']) {
    test(`untrusted TeX command ${cmd.split('{')[0]} produces no link or class`, () => {
        const out = renderMarkdown(`$${cmd}$`, BOTH);
        assert.doesNotMatch(out, /href=|class=|<a /);
    });
}

test('strips href from raw MathML', () => {
    const out = renderMarkdown('<math href="javascript:alert(1)"><mi>x</mi></math>', BOTH);
    assert.doesNotMatch(out, /javascript/);
    assert.match(out, /<math><mi>x<\/mi><\/math>/);
});

test('strips style and event attributes from raw MathML', () => {
    const out = renderMarkdown('<math><mi style="color:red" onclick="alert(1)">x</mi></math>', BOTH);
    assert.doesNotMatch(out, /style=|onclick/);
});

// --- Code highlighting (domain setting: markdown_highlight) ---

test('highlights fenced code with a known language', () => {
    const out = renderMarkdown('```js\nconst x = 1;\n```', BOTH);
    assert.match(out, /<code class="language-js">/);
    assert.match(out, /<span class="hljs-keyword">const<\/span>/);
});

test('unknown language renders as escaped plain code', () => {
    const out = renderMarkdown('```nosuchlang\n<b>not bold</b>\n```', BOTH);
    assert.doesNotMatch(out, /hljs-/);
    assert.match(out, /&lt;b&gt;not bold&lt;\/b&gt;/);
});

test('fenced code without a language is not highlighted', () => {
    assert.doesNotMatch(renderMarkdown('```\nconst x = 1;\n```', BOTH), /hljs-/);
});

test('raw spans keep only hljs-* classes', () => {
    const out = renderMarkdown('<span class="evil hljs-keyword" onclick="alert(1)">x</span>', BOTH);
    assert.match(out, /<span class="hljs-keyword">x<\/span>/);
    assert.doesNotMatch(out, /evil|onclick/);
});

test('raw span without classes passes as a bare span', () => {
    assert.match(renderMarkdown('<span style="color:red">x</span>', BOTH), /<span>x<\/span>/);
});

// --- The two settings are independent ---

test('math only: renders math but does not highlight or admit spans', () => {
    assert.match(renderMarkdown('$x$', { math: true }), /<math/);
    const out = renderMarkdown('```js\nconst x = 1;\n```\n\n<span class="hljs-keyword">x</span>', { math: true });
    assert.doesNotMatch(out, /hljs-|<span/);
});

test('highlight only: highlights code but leaves $...$ as text', () => {
    assert.match(renderMarkdown('```js\nconst x = 1;\n```', { highlight: true }), /hljs-keyword/);
    assert.doesNotMatch(renderMarkdown('$x$', { highlight: true }), /<math/);
});

test('formattingFor maps a domain row to render options', () => {
    assert.deepEqual(formattingFor({ markdown_math: 1, markdown_highlight: 0 }), { math: true, highlight: false });
    assert.deepEqual(formattingFor(undefined), { math: false, highlight: false });
});


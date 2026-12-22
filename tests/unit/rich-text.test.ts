import { describe, expect, it } from 'vitest';
import {
  cleanLinkUrl,
  cleanUserCss,
  htmlToText,
  normaliseUrl,
  safeUrl,
  sameOriginUrl,
  sanitizeRichFragment,
} from '../../src/core/index';

function render(html: string, opts = {}, origin = 'https://school.compass.education') {
  const box = document.createElement('div');
  box.append(sanitizeRichFragment(html, opts, document, origin));
  return box;
}

describe('safe rich text', () => {
  it('keeps safe formatting and removes scripts, event handlers and bad URLs', () => {
    const html = [
      '<p onclick="alert(1)">Hello <strong>bold</strong><script>window.__pwned = 1</script></p>',
      '<a href="javascript:alert(1)">bad link</a>',
      '<a href="https://example.com/page" target="_self" rel="opener">good link</a>',
      '<a href="mailto:teacher@example.com">email</a>',
      '<svg onload="alert(1)"><circle r="4"></circle></svg>',
      '<iframe src="https://evil.test"></iframe>',
      '<form action="/steal"><input value="x"></form>',
      '<style>body { display: none }</style>',
    ].join('');
    const box = render(html);
    expect(box.querySelector('script, svg, iframe, form, input, style')).toBeNull();
    expect(box.querySelector('p')?.hasAttribute('onclick')).toBe(false);
    expect(box.querySelector('p')?.textContent).not.toContain('window.__pwned');
    expect(box.querySelector('strong')?.textContent).toBe('bold');

    expect(box.querySelector('a[href^="javascript"]')).toBeNull();
    const anchors = [...box.querySelectorAll('a')];
    expect(anchors.map(a => a.textContent)).toEqual(['bad link', 'good link', 'email']);
    expect(anchors[0]?.hasAttribute('href')).toBe(false);

    const good = box.querySelector('a[href="https://example.com/page"]');
    expect(good?.getAttribute('target')).toBe('_blank');
    expect(good?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(good?.getAttribute('referrerpolicy')).toBe('no-referrer');

    expect(box.querySelector('a[href^="mailto:"]')?.getAttribute('href')).toBe('mailto:teacher@example.com');
  });

  it('allows only same-origin images when images are enabled', () => {
    const html = [
      '<img src="https://evil.test/track.png" alt="tracker" onerror="alert(1)">',
      '<img src="/download/secure/cdn/photo.png" alt="Teacher" onerror="alert(1)">',
      '<img src="data:image/png;base64,AAAA" alt="data">',
    ].join('');
    const box = render(html, { images: true });
    const imgs = [...box.querySelectorAll('img')];
    expect(imgs).toHaveLength(1);
    expect(imgs[0]?.getAttribute('src')).toBe('https://school.compass.education/download/secure/cdn/photo.png');
    expect(imgs[0]?.getAttribute('alt')).toBe('Teacher');
    expect(imgs[0]?.getAttribute('loading')).toBe('lazy');
    expect(imgs[0]?.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(imgs[0]?.hasAttribute('onerror')).toBe(false);
  });

  it('drops images when images are not enabled', () => {
    const box = render('<img src="/safe.png" alt="x">', { images: false });
    expect(box.querySelector('img')).toBeNull();
  });

  it('keeps bounded table spans and unwraps unknown tags', () => {
    const box = render(
      '<table><tr><td colspan="999">wide</td><td rowspan="2" onclick="x">tall</td></tr></table>'
      + '<custom-tag><em>kept text</em></custom-tag><p>   </p>',
    );
    const cells = box.querySelectorAll('td');
    expect(cells).toHaveLength(2);
    expect(cells[0]?.hasAttribute('colspan')).toBe(false);
    expect(cells[1]?.getAttribute('rowspan')).toBe('2');
    expect(cells[1]?.hasAttribute('onclick')).toBe(false);
    expect(box.querySelector('custom-tag')).toBeNull();
    expect(box.querySelector('em')?.textContent).toBe('kept text');
    expect(box.querySelectorAll('p')).toHaveLength(0);
  });

  it('does not overflow on deeply nested markup and drops oversized input', () => {
    const deep = '<div>'.repeat(120) + 'deep' + '</div>'.repeat(120);
    const box = render(deep);
    expect(box.textContent).toContain('deep');

    const huge = render('<p>' + 'x'.repeat(2_000_001) + '</p>');
    expect(huge.textContent).toBe('');
  });
});

describe('URL and CSS helpers', () => {
  it('checks link URLs strictly', () => {
    expect(cleanLinkUrl('uri: https://example.com/form', 'https://school.compass.education')).toBe('https://example.com/form');
    expect(cleanLinkUrl('/Services/File?x=1', 'https://school.compass.education')).toBe('https://school.compass.education/Services/File?x=1');
    expect(cleanLinkUrl('javascript:alert(1)', 'https://school.compass.education')).toBe('');
    expect(cleanLinkUrl('data:text/html,<script>', 'https://school.compass.education')).toBe('');
    expect(normaliseUrl('classroom.google.com')).toBe('https://classroom.google.com/');
    expect(normaliseUrl('http://example.com/a')).toBe('http://example.com/a');
    expect(normaliseUrl('javascript:alert(1)')).toBeNull();
    expect(normaliseUrl('data:text/html,hi')).toBeNull();
    expect(safeUrl('java\nscript:alert(1)')).toBeNull();
    expect(sameOriginUrl('https://other.test/x', 'https://school.compass.education')).toBeNull();
    expect(sameOriginUrl('/x', 'https://school.compass.education')).toBe('https://school.compass.education/x');
    expect(htmlToText('<p>One <b>two</b> three</p>')).toBe('One two three');
  });

  it('cleans user CSS and caps its length', () => {
    const clean = cleanUserCss('@import url("https://evil.test/x.css"); .card { width: expression(alert(1)); background: javascript:x; color: red; }');
    expect(clean).not.toMatch(/@import|expression\s*\(|javascript:/i);
    expect(clean).toContain('color: red');
    expect(cleanUserCss('x'.repeat(25000))).toHaveLength(20000);
    expect(cleanUserCss(null)).toBe('');
  });
});

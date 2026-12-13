import { describe, it, expect } from 'vitest';
import katex from 'katex';
import { persianDigits } from './Formula';

const render = (latex: string) => persianDigits(katex.renderToString(latex, { output: 'html', throwOnError: false }));
const text = (html: string) => html.replace(/<[^>]+>/g, '');

describe('persianDigits', () => {
  it('turns the numbers of a rendered formula into Persian digits with the Persian decimal sign', () => {
    const t = text(render('CL_1^*=\\frac{0.192}{0.192+0.037}=0.838'));
    expect(t).toContain('۰٫۸۳۸');
    expect(t).toContain('۰٫۱۹۲');
    expect(t).not.toMatch(/[0-9]/);
    // letters stay Latin
    expect(t).toContain('CL');
  });

  it('leaves attributes (sizes in em) and character entities alone', () => {
    const html = render('a_{12} = 3');
    expect(html).toMatch(/style="height:\d/);
    expect(persianDigits('<span>&#39;5</span>')).toBe('<span>&#39;<span class="fa-num">۵</span></span>');
  });
});

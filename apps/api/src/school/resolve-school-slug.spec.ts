import { resolveSchoolSlug } from './resolve-school-slug.js';

describe('resolveSchoolSlug', () => {
  it('prefers the header', () => {
    expect(
      resolveSchoolSlug(
        { 'x-school-slug': 'DPS', host: 'other.example.in' },
        'example.in',
      ),
    ).toBe('dps');
  });

  it('reads the subdomain', () => {
    expect(
      resolveSchoolSlug({ host: 'dps-noida.example.in:443' }, 'example.in'),
    ).toBe('dps-noida');
  });

  it('ignores the bare domain, www, api and deeper subdomains', () => {
    for (const host of [
      'example.in',
      'www.example.in',
      'api.example.in',
      'a.b.example.in',
      'evil.com',
    ]) {
      expect(resolveSchoolSlug({ host }, 'example.in')).toBeNull();
    }
  });
});

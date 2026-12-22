import { PLATFORMS, avatarUrl, exportText, normaliseHandle, readHandles } from './platforms';

test.each([
  ['instagram', ' @Hana.SG ', 'hana.sg'],
  ['instagram', 'https://www.instagram.com/hana.sg/?hl=en', 'hana.sg'],
  ['tiktok', 'https://www.tiktok.com/@hana', 'hana'],
  ['youtube', 'https://youtube.com/@HanaTV', 'HanaTV'],
  ['linkedin', 'https://www.linkedin.com/in/hana-lim-123/', 'hana-lim-123'],
  ['facebook', 'https://facebook.com/profile.php?id=1000123', '1000123'],
  ['whatsapp', '+65 9123-4567', '6591234567'],
  ['whatsapp', 'https://wa.me/6591234567', '6591234567'],
  ['line', 'https://line.me/ti/p/~hana', 'hana'],
])('%s accepts %s', (id, input, expected) => {
  expect(normaliseHandle(id, input)).toBe(expected);
  expect(readHandles({ [id]: input })).toEqual({ handles: { [id]: expected }, invalid: null });
});

test('bad handles name the platform, blanks are skipped', () => {
  expect(readHandles({ instagram: 'no spaces allowed' }).invalid).toBe('instagram');
  expect(readHandles({ whatsapp: '12345' }).invalid).toBe('whatsapp');
  expect(readHandles({ linkedin: 'javascript:alert(1)' }).invalid).toBe('linkedin');
  expect(readHandles({ instagram: '  ', github: '' })).toEqual({ handles: {}, invalid: null });
});

test('every link is https or absent', () => {
  PLATFORMS.forEach(({ link }) => expect(link('x') === null || link('x').startsWith('https://')).toBe(true));
  expect(avatarUrl('github', 'octocat')).toBe('https://unavatar.io/github/octocat');
  expect(avatarUrl('whatsapp', '6591234567')).toBe('');
});

test('export includes every selected platform, WhatsApp and Discord too', () => {
  const train = { name: 'Party', participants: [{ name: 'Ann', is_host: true, whatsapp: '6591234567', discord: 'ann.d', github: 'ann' }] };
  const text = exportText(train, { whatsapp: true, discord: true });
  expect(text).toContain('1. Ann (Host)');
  expect(text).toContain('WhatsApp: +6591234567');
  expect(text).toContain('Discord: @ann.d');
  expect(text).not.toContain('GitHub');
});

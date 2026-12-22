import fs from 'fs';
import path from 'path';
import { translations } from './i18n';

test('both languages have the same keys', () => {
  expect(Object.keys(translations.zh).sort()).toEqual(Object.keys(translations.en).sort());
});

test('every key used in the app exists', () => {
  const used = fs.readdirSync(__dirname).filter((f) => f.endsWith('.js') && !f.endsWith('.test.js'))
    .flatMap((f) => [...fs.readFileSync(path.join(__dirname, f), 'utf8').matchAll(/\bt\('(\w+)'/g)].map((m) => m[1]));
  expect(used.length).toBeGreaterThan(50);
  expect(used.filter((key) => !translations.en[key])).toEqual([]);
});

import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DomUtils, parseDocument } from 'htmlparser2';

const read = file => readFile(`dist/${file}`, 'utf8');

test('uncertain dates are labelled without publishing invented RSS dates', async () => {
  const [index, feed] = await Promise.all([
    read('incidents/index.html'),
    read('rss/incidents.xml'),
  ]);
  for (const [slug, label] of [
    ['2022-03-13-ransomware-scanvogn', 'Incident date unverified'],
    ['2022-03-19-ransomware-nordex-food', 'Incident date unverified'],
    ['2021-ransomware-lokaltog', '2021 (exact date unverified)'],
    ['2020-04-07-ransomware-desmi', 'April 2020 (day uncertain)'],
    ['2012-04-01-hacking-csc', 'April 2012 (approximate)'],
    ['2024-12-23-ics-tureby-alkestrup-vandvaerk', 'December 2024 (day uncertain)'],
  ]) {
    const page = await read(`incidents/${slug}/index.html`);
    const item = feed.match(new RegExp(`<item>(?:(?!</item>)[\\s\\S])*${slug}(?:(?!</item>)[\\s\\S])*</item>`));
    assert.ok(page.includes(label), `${slug}: detail label`);
    assert.ok(index.includes(label), `${slug}: index label`);
    assert.ok(item, `${slug}: RSS item`);
    assert.doesNotMatch(item[0], /<pubDate>/, `${slug}: unsupported RSS date`);
  }
  const undatedSection = index.indexOf('Unverified date');
  assert.ok(undatedSection >= 0);
  assert.ok(index.indexOf('/incidents/2022-03-13-ransomware-scanvogn', undatedSection) > undatedSection);
  assert.ok(index.indexOf('/incidents/2021-ransomware-lokaltog', undatedSection) > undatedSection);
  assert.match(index, /data-search-text="[^"]*2021 \(exact date unverified\)[^"]*"/);
});

test('translated references preserve their destination without showing Danish titles', async () => {
  const page = await read('incidents/2019-09-03-ransomware-demant/index.html');
  assert.ok(page.includes('Major Danish company shuts down IT systems (translated description)'));
  const target = 'https://www.version2.dk/artikel/dansk-gigantselskab-lukker-alle-it-systemer-efter-kritisk-it-haendelse-1088853';
  const links = DomUtils.getElementsByTagName('a', parseDocument(page).children);
  assert.ok(links.some(link => link.attribs.href === target));
  assert.ok(!page.includes('Dansk gigantselskab lukker alle IT-systemer'));
});

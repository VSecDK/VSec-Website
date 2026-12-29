import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { eventToday, startEventDisplay, updateEventDisplay } from '../src/lib/event-display.mjs';

function item(date, variant) {
  return { dataset: { eventDate: date, eventVariant: variant }, hidden: false };
}

function fixture(mode, dates) {
  const upcoming = dates.map(date => item(date, 'upcoming'));
  const past = mode === 'list' ? dates.slice().reverse().map(date => item(date, 'past')) : [];
  const sections = [upcoming, past].map(items => ({
    hidden: false,
    querySelector: () => items.find(entry => !entry.hidden),
  }));
  const count = { textContent: '' };
  const empty = { hidden: false };
  let updates = 0;
  const root = {
    dataset: { eventDisplay: mode },
    querySelectorAll: selector => selector === '[data-event-date]' ? [...upcoming, ...past] : mode === 'list' ? sections : [],
    querySelector: selector => ({
      '[data-upcoming-count]': count,
      '[data-events-empty]': empty,
      '#events-list': { dispatchEvent: () => updates++ },
    })[selector],
  };
  return { root, upcoming, past, sections, count, empty, updates: () => updates };
}

test('Copenhagen calendar date respects midnight, year and daylight saving time', () => {
  assert.equal(eventToday(new Date('2026-12-31T22:59:59Z')), '2026-12-31');
  assert.equal(eventToday(new Date('2026-12-31T23:00:00Z')), '2027-01-01');
  assert.equal(eventToday(new Date('2027-06-01T21:59:59Z')), '2027-06-01');
  assert.equal(eventToday(new Date('2027-06-01T22:00:00Z')), '2027-06-02');
  assert.equal(eventToday(new Date('2027-03-28T22:00:00Z')), '2027-03-29');
  assert.equal(eventToday(new Date('2027-10-31T23:00:00Z')), '2027-11-01');
});

test('home selects the next two, replenishes them and shows an empty state', () => {
  const f = fixture('home', ['2027-01-01', '2027-01-02', '2027-01-03']);
  updateEventDisplay(f.root, new Date('2027-01-01T12:00:00Z'));
  assert.deepEqual(f.upcoming.map(event => event.hidden), [false, false, true]);
  updateEventDisplay(f.root, new Date('2027-01-01T23:00:00Z'));
  assert.deepEqual(f.upcoming.map(event => event.hidden), [true, false, false]);
  updateEventDisplay(f.root, new Date('2027-01-03T23:00:00Z'));
  assert.deepEqual(f.upcoming.map(event => event.hidden), [true, true, true]);
  assert.equal(f.empty.hidden, false);
});

test('event list switches variants and section visibility in either direction', () => {
  const f = fixture('list', ['2027-01-01', '2027-01-02']);
  updateEventDisplay(f.root, new Date('2027-01-01T12:00:00Z'));
  assert.deepEqual(f.upcoming.map(event => event.hidden), [false, false]);
  assert.deepEqual(f.past.map(event => event.hidden), [true, true]);
  assert.equal(f.count.textContent, '2');
  assert.equal(f.sections[1].hidden, true);

  updateEventDisplay(f.root, new Date('2027-01-02T23:00:00Z'));
  assert.deepEqual(f.upcoming.map(event => event.hidden), [true, true]);
  assert.deepEqual(f.past.map(event => event.hidden), [false, false]);
  assert.equal(f.sections[0].hidden, true);
  assert.equal(f.sections[1].hidden, false);
  assert.equal(f.count.textContent, '0');
  assert.equal(f.empty.hidden, false);

  updateEventDisplay(f.root, new Date('2027-01-01T12:00:00Z'));
  assert.equal(f.count.textContent, '2');
  assert.equal(f.updates(), 3);
});

test('open tabs refresh at Copenhagen midnight and when returning from the background', () => {
  const f = fixture('home', ['2027-01-01', '2027-01-02']);
  const oldWindow = globalThis.window;
  const oldDocument = globalThis.document;
  const oldNow = Date.now;
  let now = Date.parse('2027-01-01T22:59:30Z');
  let timer;
  const windowListeners = {};
  const documentListeners = {};
  globalThis.window = {
    clearTimeout: () => {},
    setTimeout: (callback, delay) => { timer = { callback, delay }; return 1; },
    addEventListener: (name, callback) => { windowListeners[name] = callback; },
  };
  globalThis.document = {
    hidden: false,
    addEventListener: (name, callback) => { documentListeners[name] = callback; },
  };
  Date.now = () => now;
  try {
    startEventDisplay(f.root);
    assert.equal(timer.delay, 30_000);
    assert.deepEqual(f.upcoming.map(event => event.hidden), [false, false]);
    now += 30_000;
    timer.callback();
    assert.deepEqual(f.upcoming.map(event => event.hidden), [true, false]);
    assert.equal(timer.delay, 60 * 60 * 1000);
    now = Date.parse('2027-01-02T23:00:00Z');
    documentListeners.visibilitychange();
    assert.equal(f.empty.hidden, false);
    assert.equal(typeof windowListeners.pageshow, 'function');
  } finally {
    Date.now = oldNow;
    globalThis.window = oldWindow;
    globalThis.document = oldDocument;
  }
});

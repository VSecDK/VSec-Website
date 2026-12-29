const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Copenhagen',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function eventToday(now = new Date()) {
  const parts = Object.fromEntries(dateFormatter.formatToParts(now).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function updateEventDisplay(root, now = new Date()) {
  const today = eventToday(now);
  const home = root.dataset.eventDisplay === 'home';
  let upcomingCount = 0;

  root.querySelectorAll('[data-event-date]').forEach(event => {
    const upcoming = event.dataset.eventDate >= today;
    if (home) {
      event.hidden = !upcoming || upcomingCount >= 2;
      if (upcoming) upcomingCount++;
    } else {
      event.hidden = upcoming !== (event.dataset.eventVariant === 'upcoming');
      if (upcoming && event.dataset.eventVariant === 'upcoming') upcomingCount++;
    }
  });

  root.querySelectorAll('[data-event-section]').forEach(section => {
    section.hidden = !section.querySelector('[data-event-date]:not([hidden])');
  });
  const count = root.querySelector('[data-upcoming-count]');
  if (count) count.textContent = String(upcomingCount);
  const empty = root.querySelector('[data-events-empty]');
  if (empty) empty.hidden = upcomingCount > 0;
  root.querySelector('#events-list')?.dispatchEvent(new Event('events-updated'));
}

export function startEventDisplay(root) {
  let timer;
  const update = () => {
    window.clearTimeout(timer);
    const now = Date.now();
    updateEventDisplay(root, new Date(now));

    // Find the next Copenhagen date boundary, including daylight-saving changes.
    const today = eventToday(new Date(now));
    let low = now;
    let high = now + 30 * 60 * 60 * 1000;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (eventToday(new Date(middle)) === today) low = middle;
      else high = middle;
    }
    // Recheck hourly too, in case the system clock changes.
    timer = window.setTimeout(update, Math.min(high - now, 60 * 60 * 1000));
  };
  update();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) update();
  });
  window.addEventListener('pageshow', update);
}

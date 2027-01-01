import {localDay} from './tasks.mjs';

export function eventStatus(eventDate, today = localDay()) {
  return eventDate < today ? 'past' : 'upcoming';
}

export function nextLocalMidnight(now) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
}

// Keep multi-day events visible through their final local calendar day.
export function upcomingEvents(events, today = localDay()) {
  return events.filter(event => (event.endDate || event.date) >= today)
    .sort((a,b) => a.date.localeCompare(b.date));
}

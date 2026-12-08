// Weekly timetable (content/timetable.json, schema 1.0): validation and the
// grid shown on the homepage, classes page and intro pass page. Shared by the
// site build and the admin preview, so the preview matches the live page.
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const STYLES = ['flow', 'sweat', 'calm', 'found'];
const MAX_CLASSES = 12;

const escape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// Returns an error message, or '' when the timetable is valid.
function validate(timetable) {
  if (!timetable || timetable.schema_version !== '1.0' || !Array.isArray(timetable.days) || timetable.days.length !== 7) {
    return 'Timetable must contain Monday to Sunday';
  }
  for (const [index, day] of timetable.days.entries()) {
    if (day.day !== DAYS[index] || !Array.isArray(day.classes) || day.classes.length > MAX_CLASSES) {
      return `Invalid timetable day at position ${index + 1}`;
    }
    let previous = '';
    for (const item of day.classes) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time) ||
        typeof item.name !== 'string' || !item.name.trim() || item.name.length > 32 ||
        !STYLES.includes(item.style) || item.time < previous) {
        return `Invalid or unsorted class on ${day.day}`;
      }
      previous = item.time;
    }
  }
  return '';
}

// Puts each day's classes in start-time order (the admin does this before saving).
function sortClasses(timetable) {
  for (const day of timetable.days) day.classes.sort((a, b) => String(a.time).localeCompare(String(b.time)));
  return timetable;
}

function render(timetable) {
  return '<div class="tt-grid">\n' + timetable.days.map((day, index) => {
    const classes = day.classes.map((item) =>
      `          <li class="cls-${item.style}"><div class="meta"><span class="time">${item.time}</span><span class="name">${escape(item.name)}</span></div></li>`
    ).join('\n');
    return `      <div class="day${index >= 5 ? ' weekend' : ''}">\n` +
      `        <div class="day-head"><h3>${day.day}</h3><span class="count">${day.classes.length}</span></div>\n` +
      `        <ul class="day-classes">\n${classes}\n        </ul>\n      </div>`;
  }).join('\n') + '\n    </div>';
}

module.exports = {DAYS, STYLES, MAX_CLASSES, validate, sortClasses, render};

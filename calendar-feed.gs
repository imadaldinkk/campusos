// Add to your Apps Script project. Deploy > New deployment > Web app (Execute as: Me, Access: Anyone).
const TOKEN = 'change-this-to-a-long-random-text';
const CALENDAR_ID = 'primary'; // or the ID of the calendar your sheet sync writes to
function doGet(e) {
  if (e.parameter.token !== TOKEN) return ContentService.createTextOutput('{}');
  const cal = CALENDAR_ID === 'primary' ? CalendarApp.getDefaultCalendar() : CalendarApp.getCalendarById(CALENDAR_ID);
  const now = Date.now(), day = 864e5, tz = Session.getScriptTimeZone();
  const out = cal.getEvents(new Date(now - 200 * day), new Date(now + 200 * day)).map(v => ({
    title: v.getTitle(),
    date: Utilities.formatDate(v.getStartTime(), tz, 'yyyy-MM-dd'),
    time: Utilities.formatDate(v.getStartTime(), tz, 'HH:mm')
  }));
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

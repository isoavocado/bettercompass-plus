// Health check: an in-memory log of every Compass request, labelled with the part of the interface it feeds.
// Each entry keeps the request, its reply, a shape check against what the page needs, and the DOM selectors that
// show it. Nothing is stored on disk; entries clear automatically after one hour, and exporting is opt-in and
// redacts secrets first.
const HEALTH_MAX = 300;
const HEALTH_TTL_MS = 60 * 60 * 1000;
let healthPruneTimer = 0;
const healthLog = { entries: [], seq: 0, listeners: new Set() };
const healthUi = { prettyJson: false, hideBase64: true, originalOpen: new Set(), tester: null };     // survives re-renders of the health page

// ---- base64 replacement ----
const HEALTH_BASE64_MIN = 512;
function healthIsBase64String(v) {
  if (typeof v !== 'string' || v.length < HEALTH_BASE64_MIN) return false;
  let s = v.endsWith('…') ? v.slice(0, -1) : v;
  if (s.length < HEALTH_BASE64_MIN) return false;
  const dm = /^data:([^,]*),/i.exec(s);
  if (dm && !/;base64$/i.test(dm[1])) return false;
  let body;
  if (dm) body = s.slice(dm[0].length).replace(/\s+/g, '');
  else {
    const trimmed = s.trim();
    if (/\s/.test(trimmed)) return false;               // bare base64 has no spaces or line breaks
    body = trimmed;
  }
  if (body.length < HEALTH_BASE64_MIN || !/^[A-Za-z0-9+/=]+$/.test(body)) return false;
  if (dm) return true;                                   // declared data:...;base64 URL
  if (body.length % 4 !== 0) return false;
  if (/={1,2}$/.test(body)) return true;                 // padding is a strong base64 signal
  // Reject long plain words and repeated junk like 'aaaa…' or 'Ab1Ab1…'.
  const distinct = new Set(body).size;
  const classes = [/[A-Z]/, /[a-z]/, /\d/, /[+/]/].filter(re => re.test(body)).length;
  return distinct >= 12 && classes >= 2;
}
function healthStripBase64(value, depth = 0) {
  if (depth > 14) return '[depth limit]';
  if (typeof value === 'string') return healthIsBase64String(value) ? '<base64 string>' : value;
  if (Array.isArray(value)) return value.map(v => healthStripBase64(v, depth + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = healthStripBase64(v, depth + 1);
    return out;
  }
  return value;
}
function healthStripBase64Text(value) {
  return String(value ?? '')
    .replace(/data:[^,\s"'<>]*;base64,[A-Za-z0-9+/=\r\n]+/gi, '<base64 string>')
    .replace(/[A-Za-z0-9+/=]{512,}/g, m => healthIsBase64String(m) ? '<base64 string>' : m);
}
// Keep big replies small in the in-memory log. Long base64 is cut to a readable prefix
// (and the replacer still recognises it because the prefix stays base64-shaped).
function healthLimitJson(value, depth = 0) {
  if (depth > 14) return '[depth limit]';
  if (typeof value === 'string') {
    const max = healthIsBase64String(value) ? 2048 : 20000;
    return value.length > max ? value.slice(0, max) + '…' : value;
  }
  if (Array.isArray(value)) return value.slice(0, 2000).map(v => healthLimitJson(v, depth + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value).slice(0, 2000)) out[k] = healthLimitJson(v, depth + 1);
    return out;
  }
  return value;
}

// label -> what it feeds in the interface, the DOM selectors, and the shape check to run
const HEALTH_LABELS = {
  'Calendar events': { page: 'timetable', consumers: 'Calendar page, week timetable, Up Next widget', selectors: ['.tt .period', '.up-next-body'], kind: 'events' },
  'News feed': { page: 'news', consumers: 'News page list, home News widget', selectors: ['.feed-item', '.news-mini'], kind: 'feed' },
  'Class news feed': { page: 'classes', consumers: 'Class window news', selectors: ['.class-news-item', '.lw-classnews'], kind: 'feed' },
  'News read state': { page: 'news', consumers: 'News item read state', selectors: ['.feed-item'], kind: 'write' },
  'News saved state': { page: 'news', consumers: 'News item saved state', selectors: ['.feed-item'], kind: 'write' },
  'News reaction': { page: 'news', consumers: 'News item reaction bar', selectors: ['.feed-item'], kind: 'write' },
  'Chronicle': { page: 'news', consumers: 'News page Chronicle panel, lesson window', selectors: ['.chronicle-pane', '.chron-entry'], kind: 'chronicle' },
  'Staff': { page: 'staff', consumers: 'Staff page, lesson window teacher details', selectors: ['.staff-row', '.staff-list'], kind: 'staff' },
  'Learning tasks': { page: 'tasks', consumers: 'Learning tasks page, task window, home Tasks widget', selectors: ['.tasks-list .task', '.task-group', '.planner-card'], kind: 'tasks' },
  'Academic years': { page: 'tasks', consumers: 'Tasks page year filter', selectors: ['.year-select'], kind: 'list-generic' },
  'Task categories': { page: 'tasks', consumers: 'Tasks page category filter and colour legend', selectors: ['.filter-categories'], kind: 'list-generic' },
  'Task file upload': { page: 'tasks', consumers: 'Task window submit box (file)', selectors: ['.task-upload'], kind: 'upload' },
  'Task link upload': { page: 'tasks', consumers: 'Task window submit box (link)', selectors: ['.task-upload'], kind: 'upload' },
  'Task submission': { page: 'tasks', consumers: 'Task window submit box', selectors: ['.task-upload'], kind: 'write' },
  'Events': { page: 'events', consumers: 'Events page upcoming tab', selectors: ['.ev-row', '.ev-panel'], kind: 'events' },
  'Past events': { page: 'events', consumers: 'Events page past tab', selectors: ['.ev-row', '.ev-panel'], kind: 'events' },
  'Clubs': { page: 'events', consumers: 'Events page clubs tab', selectors: ['.ev-row', '.ev-panel'], kind: 'clubs' },
  'Action centre': { page: 'events', consumers: 'Events page', selectors: ['.ev-row'], kind: 'events' },
  'Locations': { page: 'rooms', consumers: 'Locations page, room details', selectors: ['.room', '.tasks-list'], kind: 'locations' },
  'Lesson details': { page: 'timetable', consumers: 'Lesson window', selectors: ['.win .lw-body'], kind: 'lesson' },
  'Class lessons': { page: 'timetable', consumers: 'Lesson window (all lessons, changes), timetable lesson changes', selectors: ['.win .lw-list', '.tt .period'], kind: 'classes' },
  'Class resources': { page: 'timetable', consumers: 'Lesson window resources', selectors: ['.win .lw-body'], kind: 'docs' },
  'Lesson plan': { page: 'timetable', consumers: 'Lesson window plan', selectors: ['.plan-box', '.win .lw-detail'], kind: 'text' },
  'School favourites': { page: 'home', consumers: 'App bar school favourites menu', selectors: ['.fav-dropdown'], kind: 'raw' },
  'Class banner': { page: 'timetable', consumers: 'Lesson window banner', selectors: ['.lw-hero'], kind: 'generic' },
  'File preview': { page: 'docs', consumers: 'School docs preview, lesson resources', selectors: ['.doc-preview'], kind: 'file', file: true, noBody: true },
  'File download': { page: 'docs', consumers: 'School docs and lesson resource downloads', selectors: ['.doc-tree', '.doc-list'], kind: 'file', file: true, noBody: true },
  'Photo': { page: 'staff', consumers: 'Photo viewer download', selectors: ['.avatar', '.win'], kind: 'file', file: true, noBody: true },
  'Report generation': { page: 'reports', consumers: 'Reports page download button', selectors: ['.rep-row'], kind: 'generic' },
  'Report queue': { page: 'reports', consumers: 'Reports page download button', selectors: ['.rep-row'], kind: 'reportQueue' },
  'Reports list': { page: 'reports', consumers: 'Reports page', selectors: ['.rep-list .rep-row'], kind: 'reports' },
  'NAPLAN graphs': { page: 'reports', consumers: 'Reports page progress graphs', selectors: ['.graph-card'], kind: 'graphs' },
  'Form groups': { page: 'staff', consumers: 'Profile popover', selectors: ['.profile-popover'], kind: 'list-generic' },
  'Class list': { page: 'classes', consumers: 'Classes page, class window', selectors: ['.classes-grid', '.class-card'], kind: 'classlist' },
  'User details': { page: 'home', consumers: 'Profile popover, staff details card', selectors: ['.profile-popover'], kind: 'generic' },
  'School terms': { page: 'home', consumers: 'Week badge, timetable break cells, week widget', selectors: ['.wk', '.tpg-cell.break', '.widget'], kind: 'terms' },
  'School docs': { page: 'docs', consumers: 'School docs page, global search', selectors: ['.doc-tree', '.doc-list'], kind: 'docs' },
  'Attendance: day periods': { page: 'attendance', consumers: 'Attendance page day view', selectors: ['.att-page'], kind: 'list-generic' },
  'Attendance: day overview': { page: 'attendance', consumers: 'Attendance page day summary', selectors: ['.att-page'], kind: 'generic' },
  'Attendance: term summary': { page: 'attendance', consumers: 'Attendance page term table', selectors: ['.att-page'], kind: 'list-generic' },
  'Attendance: half-day grid': { page: 'attendance', consumers: 'Attendance page year grid', selectors: ['.att-page'], kind: 'list-generic' },
  'Attendance: subject summary': { page: 'attendance', consumers: 'Attendance page subject summary', selectors: ['.att-page'], kind: 'list-generic' },
  'Attendance: approvals': { page: 'attendance', consumers: 'Attendance page approvals table', selectors: ['.att-page'], kind: 'list-generic' },
  'Weather forecast': { page: 'home', consumers: 'Home Weather widget', selectors: ['.wx'], kind: 'weather' },
  'Weather place lookup': { page: 'home', consumers: 'Home Weather widget location', selectors: ['.wx'], kind: 'geo' },
  'Endpoint tester': { page: '', consumers: 'Health check endpoint tester', selectors: [], kind: 'endpoint' },
};

const HEALTH_PATH_LABELS = {
  '/Services/Calendar.svc/GetCalendarEventsByUser': 'Calendar events',
  '/Services/Feed.svc/GetFeedItems': 'News feed',
  '/Services/Feed.svc/GetFeedItemsByActivityId': 'Class news feed',
  '/Services/Feed.svc/SetRead': 'News read state',
  '/Services/Feed.svc/SaveToUser': 'News saved state',
  '/Services/Feed.svc/ReactToItem': 'News reaction',
  '/Services/ChronicleV2.svc/GetUserChronicleFeedThin': 'Chronicle',
  '/Services/User.svc/GetAllStaffWithoutActiveAt': 'Staff',
  '/Services/LearningTasks.svc/GetAllLearningTasksByUserId': 'Learning tasks',
  '/Services/LearningTasks.svc/GetAllTaskCategories': 'Task categories',
  '/Services/FileUpload/FileUploadHandler': 'Task file upload',
  '/Services/FileAssets.svc/UploadSubmissionUrlWithPost': 'Task link upload',
  '/Services/LearningTasks.svc/CreateTaskStudentSubmission': 'Task submission',
  '/Services/ActionCentre.svc/GetEvents': 'Events',
  '/Services/ActionCentre.svc/GetPastEvents': 'Past events',
  '/Services/ActionCentre.svc/GetUpcomingClubs': 'Clubs',
  '/Services/ActionCentre.svc/GetActionCentre': 'Action centre',
  '/Services/ReferenceDataCache.svc/GetAllLocations': 'Locations',
  '/Services/Activity.svc/GetLessonsByInstanceIdQuick': 'Lesson details',
  '/Services/Activity.svc/GetLessonsByInstanceId': 'Class lessons',
  '/Services/Wiki.svc/GetActivityAndSubjectResourcesNode': 'Class resources',
  '/Services/Activity.svc/GetHeaderImageUrlByActivityId': 'Class banner',
  '/Services/FileAssets.svc/DownloadFile': 'File preview',
  '/Services/FileDownload/FileRequestHandler': 'File download',
  '/Services/LongRunningFileRequest.svc/QueueTask': 'Report queue',
  '/Services/Reports/Download': 'Report generation',
  '/Services/Reports/ReportViewer': 'Report generation',
  '/Services/Reports.svc/GetMyReportsList': 'Reports list',
  '/Services/AnalyticsV2.svc/GetLatestGraphsByUserIds': 'NAPLAN graphs',
  '/Services/User.svc/GetStudentFormGroups': 'Form groups',
  '/Services/Subjects.svc/GetStandardClassesOfUserInAcademicGroup': 'Class list',
  '/Services/Subjects.svc/GetStandardClassesOfSubject': 'Class list',
  '/Services/User.svc/GetUserDetailsBlobByUserId': 'User details',
  '/Services/ReferenceDataCache.svc/GetAllTerms': 'School terms',
  '/Services/Wiki.svc/GetSchoolDocumentationNode': 'School docs',
  '/Services/ReferenceDataCache.svc/GetAllAcademicGroups': 'Academic years',
  '/Services/AttendanceV2.svc/GetPeriodsForTimeline': 'Attendance: day periods',
  '/Services/AttendanceV2.svc/GetDayOverviewForTimeline': 'Attendance: day overview',
  '/Services/ReferenceData.svc/GetTermAttendanceDays': 'Attendance: term summary',
  '/Services/AttendanceV2.svc/GetHalfDaySummaryGridLines': 'Attendance: half-day grid',
  '/Services/Attendance.svc/GetAttendanceSummary': 'Attendance: subject summary',
  '/Services/Attendance.svc/GetSchoolApprovals': 'Attendance: approvals',
};

// Known Compass service endpoints for the endpoint tester. The first group is from
// github.com/heheleo/compass-education; the second group is the paths this extension uses.
// The OneRoster routes come from the OneRoster standard (/ims/oneroster); a school's Compass
// may answer them with 401 unless an OAuth token is sent.
// {{userId}}, {{today}} and {{year}} in a body are filled in when you pick the preset.
const HEALTH_COMPASS_PRESETS = [
  { id: 'terms', label: 'School terms', method: 'GET', path: '/Services/ReferenceDataCache.svc/GetAllTerms?sessionstate=readonly&page=1&start=0&limit=100' },
  { id: 'academic-groups', label: 'Academic years', method: 'GET', path: '/Services/ReferenceDataCache.svc/GetAllAcademicGroups?sessionstate=readonly&page=1&start=0&limit=100' },
  { id: 'campuses', label: 'Campuses', method: 'GET', path: '/Services/ReferenceDataCache.svc/GetAllCampuses?sessionstate=readonly&page=1&start=0&limit=100' },
  { id: 'locations', label: 'Locations (rooms)', method: 'GET', path: '/Services/ReferenceDataCache.svc/GetAllLocations?sessionstate=readonly&page=1&start=0&limit=10000' },
  { id: 'year-levels', label: 'Year levels', method: 'GET', path: '/Services/ReferenceDataCache.svc/GetAllYearLevels?sessionstate=readonly&page=1&start=0&limit=100' },
  { id: 'calendar', label: 'Calendar events', method: 'POST', path: '/Services/Calendar.svc/GetCalendarEventsByUser?sessionstate=readonly&ExcludeNonRelevantPd=true', body: '{"userId":{{userId}},"homePage":true,"activityId":null,"subjectId":null,"locationId":null,"staffIds":null,"startDate":"{{today}}","endDate":"{{today}}","page":1,"start":0,"limit":200}' },
  { id: 'feed', label: 'News feed', method: 'POST', path: '/Services/Feed.svc/GetFeedItems', body: '{"count":5,"sortBy":2,"filterOptions":{"isSavedOnly":false,"readFilter":1,"tags":[]}}' },
  { id: 'chronicle', label: 'Chronicle', method: 'POST', path: '/Services/ChronicleV2.svc/GetUserChronicleFeedThin', body: '{"targetUserId":{{userId}},"startDate":"{{year}}-01-01T00:00:00.000Z","endDate":"{{year}}-12-31T12:59:59.000Z","filterCategoryIds":[-1],"asParent":false,"start":0,"pageSize":5,"sortOrder":0}' },
  { id: 'tasks', label: 'Learning tasks', method: 'POST', path: '/Services/LearningTasks.svc/GetAllLearningTasksByUserId?sessionstate=readonly', body: '{"userId":{{userId}},"forceTaskId":0,"showHiddenTasks":false,"page":1,"start":0,"limit":20,"sort":"[{\\"property\\":\\"groupName\\",\\"direction\\":\\"ASC\\"},{\\"property\\":\\"dueDateTimestamp\\",\\"direction\\":\\"DESC\\"}]"}' },
  { id: 'task-categories', label: 'Task categories', method: 'POST', path: '/Services/LearningTasks.svc/GetAllTaskCategories', body: '{"page":1,"start":0,"limit":25}' },
  { id: 'staff', label: 'Staff list', method: 'POST', path: '/Services/User.svc/GetAllStaff?sessionstate=readonly', body: '{"page":1,"start":0,"limit":25}' },
  { id: 'staff-directory', label: 'Staff directory', method: 'POST', path: '/Services/User.svc/GetAllStaffWithoutActiveAt', body: '{}' },
  { id: 'user-details', label: 'User details (your ID)', method: 'POST', path: '/Services/User.svc/GetUserDetailsBlobByUserId', body: '{"targetUserId":{{userId}}}' },
  { id: 'class-teachers', label: 'Class teachers', method: 'POST', path: '/Services/Communications.svc/GetClassTeacherDetailsByStudent', body: '{"userId":{{userId}}}' },
  { id: 'group-activities', label: 'Classes (group activities)', method: 'POST', path: '/Services/Activity.svc/GetGroupActiviesList?sessionstate=readonly', body: '{"page":1,"start":0,"limit":25}' },
  { id: 'events', label: 'Events', method: 'POST', path: '/Services/ActionCentre.svc/GetEvents', body: '{}' },
  { id: 'past-events', label: 'Past events', method: 'POST', path: '/Services/ActionCentre.svc/GetPastEvents', body: '{}' },
  { id: 'clubs', label: 'Clubs', method: 'POST', path: '/Services/ActionCentre.svc/GetUpcomingClubs', body: '{}' },
  { id: 'form-groups', label: 'Form groups', method: 'POST', path: '/Services/User.svc/GetStudentFormGroups?sessionstate=readonly', body: '{"page":1,"start":0,"limit":25}' },
  { id: 'school-docs', label: 'School docs', method: 'POST', path: '/Services/Wiki.svc/GetSchoolDocumentationNode?sessionstate=readonly', body: '{}' },
  { id: 'reports', label: 'Reports list', method: 'POST', path: '/Services/Reports.svc/GetMyReportsList?sessionstate=readonly', body: '{"userId":{{userId}},"page":1,"start":0,"limit":50}' },
  { id: 'attendance-summary', label: 'Attendance summary', method: 'POST', path: '/Services/Attendance.svc/GetAttendanceSummary', body: '{"startDate":"{{today}}","endDate":"{{today}}","studentStatus":"2","inClass":["0","1"],"overall":["0","1"],"okClass":["0","1"],"vce":["0","1"],"schl":["0","1"],"perspective":"1","totalWholeDayLimit":"0","totalPartialDayLimit":"0","userId":"{{userId}}"}' },
];

// OneRoster collection routes on the school's Compass site. All are GET requests.
const HEALTH_ONEROSTER_PRESETS = [
  { id: 'oneroster-academic-sessions', label: 'OneRoster: academic sessions', path: '/ims/oneroster/academicSessions' },
  { id: 'oneroster-classes', label: 'OneRoster: classes', path: '/ims/oneroster/classes' },
  { id: 'oneroster-courses', label: 'OneRoster: courses', path: '/ims/oneroster/courses' },
  { id: 'oneroster-enrollments', label: 'OneRoster: enrollments', path: '/ims/oneroster/enrollments' },
  { id: 'oneroster-grading-periods', label: 'OneRoster: grading periods', path: '/ims/oneroster/gradingPeriods' },
  { id: 'oneroster-orgs', label: 'OneRoster: orgs', path: '/ims/oneroster/orgs' },
  { id: 'oneroster-schools', label: 'OneRoster: schools', path: '/ims/oneroster/schools' },
  { id: 'oneroster-students', label: 'OneRoster: students', path: '/ims/oneroster/students' },
  { id: 'oneroster-teachers', label: 'OneRoster: teachers', path: '/ims/oneroster/teachers' },
  { id: 'oneroster-terms', label: 'OneRoster: terms', path: '/ims/oneroster/terms' },
  { id: 'oneroster-users', label: 'OneRoster: users', path: '/ims/oneroster/users' },
];

function healthCompassBody(body) {
  if (!body) return '';
  const uid = (typeof cachedUserId !== 'undefined' && cachedUserId) || (typeof getUserId === 'function' ? getUserId() : null);
  const now = new Date();
  return body
    .replace(/\{\{userId\}\}/g, String(uid ?? 0))
    .replace(/\{\{today\}\}/g, now.toLocaleDateString('sv'))
    .replace(/\{\{year\}\}/g, String(now.getFullYear()));
}

function healthLabelFor(path) {
  const p = String(path || '').split('?')[0];
  if (HEALTH_PATH_LABELS[p]) return HEALTH_PATH_LABELS[p];
  const seg = p.split('/').filter(Boolean).pop() || 'Compass service';
  return seg.replace(/([a-z])([A-Z])/g, '$1 $2');
}

function healthMeta(label) {
  return HEALTH_LABELS[label] || { page: '', consumers: 'Compass data', selectors: [], kind: 'generic' };
}

// ---- which JSON fields feed which DOM parts ----
const FEED_DOM_RULES = [
  { path: 'title', dom: '.feed-item .feed-title', use: 'Post headline' },
  { path: 'itemContent', dom: '.feed-item .feed-body', use: 'Post body (rich text)' },
  { path: 'createdTimestamp', dom: '.feed-item .feed-meta', use: 'Date line under the author' },
  { path: ['createdUserName', 'overrideCreatorName'], dom: '.feed-item .feed-author', use: 'Author name' },
  { path: 'userPhotoPath', dom: '.feed-item .avatar img', use: 'Author photo' },
  { path: 'isRead', dom: '.feed-item.unread', use: 'Unread marker and read button' },
  { path: 'isSaved', dom: '.feed-item .feed-save-btn', use: 'Save button state' },
  { path: ['reaction', 'reactionCount[].count', 'reactionCount[].reactionType'], dom: '.feed-item .react-btn', use: 'Reaction bar' },
  { path: ['tags[].name', 'tags[].displayValue', 'tags[].value'], dom: '.feed-item .chips', use: 'Chips under the title' },
  { path: 'isPriority', dom: '.feed-item .chips', use: 'Priority chip' },
  { path: 'canReact', dom: '.feed-item .reactions', use: 'Shows or hides the reaction bar' },
  { path: 'viewCount', dom: '.feed-item .feed-views-count', use: 'View counter' },
  { path: 'attachments[].name', dom: '.feed-item .feed-attachment', use: 'Attachment name and download link' },
  { path: 'attachments[].path', dom: '.feed-item .feed-attachment', use: 'Attachment download address' },
];

const HEALTH_FIELD_DOMS = {
  'News feed': FEED_DOM_RULES,
  'Class news feed': [
    { path: 'title', dom: '.class-news-item .feed-title', use: 'Class news headline' },
    { path: 'itemContent', dom: '.class-news-item .class-news-text', use: 'Class news body' },
    { path: 'createdTimestamp', dom: '.class-news-item .feed-meta', use: 'Date line' },
    { path: 'createdUserName', dom: '.class-news-item .feed-meta', use: 'Author line' },
    { path: 'viewCount', dom: '.class-news-views', use: 'View counter' },
    { path: 'attachments[].name', dom: '.class-news-item .feed-attachment', use: 'Attachment link and name' },
    { path: 'attachments[].path', dom: '.class-news-item .feed-attachment', use: 'Attachment download address' },
  ],
  'User details': [
    { path: ['userFirstName', 'firstName'], dom: '.profile-popover .profile-names', use: 'Profile name' },
    { path: ['userLastName', 'userPreferredLastName', 'lastName'], dom: '.profile-popover .profile-names', use: 'Profile name' },
    { path: 'userFullName', dom: '.profile-popover .profile-names', use: 'Fallback full name' },
    { path: ['userPreferredName', 'preferredName'], dom: '.profile-popover .profile-names', use: 'Profile display name' },
    { path: ['userDisplayCode', 'userYearLevel', 'userYearLevelId', 'userFormGroup'], dom: '.profile-popover .profile-names', use: 'Code, year and form group line' },
    { path: ['userPhotoPath', 'photo'], dom: '.profile-popover .profile-avatar img', use: 'Profile photo' },
    { path: ['userHouse', 'house'], dom: '.profile-house', use: 'House pill' },
    { path: ['userHouseColour', 'userHouseColor', 'houseColour', 'houseColor', 'userHouseBackgroundColour', 'userHouseBackgroundColor'], dom: '.profile-house .house-dot', use: 'House pill colour' },
    { path: ['userEmail', 'email'], dom: '.profile-popover', use: 'Contact details' },
  ],
  'Task categories': [
    { path: 'categoryId', dom: '.filter-categories input, .task .task-type', use: 'Category filter and task type pill' },
    { path: 'categoryName', dom: '.filter-categories label, .task .task-type', use: 'Category name' },
    { path: 'categoryColour', dom: '.filter-categories .category-dot, .task .task-type', use: 'Category colour' },
  ],
  'Academic years': [
    { path: ['id', 'importIdentifier'], dom: '.year-select option', use: 'Year filter option value' },
    { path: 'name', dom: '.year-select option', use: 'Year filter option label' },
    { path: 'isRelevant', dom: '.year-select', use: 'Year selected by default' },
  ],
  'Attendance: day periods': [
    { path: ['periodId', 'name', 'importIdentifier'], dom: '.att-block', use: 'Period block label and tooltip' },
    { path: ['start', 'finish'], dom: '.att-block', use: 'Position and width on the day timeline' },
    { path: ['status', 'statusName', 'extendedStatus.shortCode', 'extendedStatus.d'], dom: '.att-block.tone-ok, .att-block.tone-bad, .att-legend', use: 'Block colour and status text' },
    { path: ['teachingTime', 'onCampus'], dom: '.att-block.nonteaching', use: 'Teaching and on-campus styling' },
  ],
  'Attendance: day overview': [
    { path: ['start', 'finish'], dom: '.att-seg', use: 'Day segment position on the timeline' },
    { path: ['status', 'statusName', 'onCampus'], dom: '.att-seg.tone-ok, .att-seg.tone-bad', use: 'Segment colour and tooltip' },
  ],
  'Attendance: term summary': [
    { path: 'termName', dom: '.att-table', use: 'Term row heading' },
    { path: 'attendanceRatePercent', dom: '.att-table', use: 'Attendance percentage column' },
    { path: ['wholePresent', 'wholeCounted', 'wholeNotCounted', 'partialPresent', 'partialCounted', 'partialNotCounted', 'fullDayAbsence', 'halfDayAbsence'], dom: '.att-table', use: 'Attendance count columns' },
  ],
  'Attendance: half-day grid': [
    { path: ['date', 'dateEqualityProperty'], dom: '.att-cell', use: 'Calendar cell position' },
    { path: ['amStatus', 'amStatusDesc', 'amStatusName'], dom: '.att-cell', use: 'Morning half colour and tooltip' },
    { path: ['pmStatus', 'pmStatusDesc', 'pmStatusName'], dom: '.att-cell', use: 'Afternoon half colour and tooltip' },
    { path: ['countedAbsence', 'wholeDayAbsence', 'partialAbsence'], dom: '.att-cell', use: 'Absence markers in the cell' },
  ],
  'Attendance: subject summary': [
    { path: ['an', 'fg'], dom: '.att-table', use: 'Subject row heading and group' },
    { path: ['ta', 'p', 'pa', 'authorizedabsence', 'unauthorizedabsence', 'l'], dom: '.att-table', use: 'Attendance figures in the subject table' },
  ],
  'Attendance: approvals': [
    { path: ['n', 'l'], dom: '.att-table', use: 'Approval activity and location cells' },
    { path: ['start', 'finish', 'comment'], dom: '.att-table', use: 'Approval time and comment cells' },
  ],
};

const HEALTH_KIND_DOMS = {
  events: [
    { path: ['instanceId', 'id'], dom: '.tt .period, .ev-row', use: 'Identifies a lesson or event' },
    { path: ['subjectLongName', 'title', 'name'], dom: '.tt .period, .ev-row .ev-name', use: 'Lesson or event title' },
    { path: ['start', 'finish'], dom: '.tt .period, .ev-row .ev-meta, .lw-when', use: 'Position on the timetable and date line' },
    { path: ['locations[].locationName', 'location.locationName', 'locationComments', 'sessions[].locationComments', 'sessions[].location.locationName'], dom: '.tt .period, .ev-row .ev-meta', use: 'Room or event place' },
    { path: ['runningStatus', 'cancelled'], dom: '.tt .period, .ev-status', use: 'Cancelled or changed state' },
    { path: ['managers[].ManagerName', 'managers[].CoveringName', 'managers[].ManagerTextReadable', 'managers[].managerName', 'ManagerTextReadable'], dom: '.tt .period, .win .lw-body', use: 'Teacher names' },
    { path: ['managers[].ManagerImportIdentifier', 'managers[].managerImportIdentifier', 'managers[].managerUserId', 'managers[].ManagerUserId'], dom: '.tt .period, .win .lw-body', use: 'Teacher codes and links' },
    { path: ['allDay'], dom: '.tt .all-day, .ev-row', use: 'All-day entry placement' },
    { path: ['period', 'backgroundColor', 'textColor'], dom: '.tt .period', use: 'Timetable position and lesson colour' },
    { path: ['description', 'additionalDetails'], dom: '.ev-text', use: 'Event details text' },
    { path: ['dressCode', 'whatToBring'], dom: '.ev-text', use: 'What to wear or bring' },
    { path: ['studentMedicalInfo[].title', 'studentMedicalInfo[].description'], dom: '.gate', use: 'Hidden medical notes panel' },
  ],
  tasks: [
    { path: ['name', 'taskTitleOnReport'], dom: '.task .feed-title, .planner-card-title', use: 'Task title' },
    { path: 'dueDateTimestamp', dom: '.task .feed-meta, .planner-card', use: 'Due date and overdue state' },
    { path: ['subjectName', 'groupName'], dom: '.task .feed-meta, .task-group-title', use: 'Subject and class grouping' },
    { path: 'categoryId', dom: '.task .task-type', use: 'Task type pill' },
    { path: ['students[].submissionStatus', 'students[].submissions[].fileName', 'students[].submissions[].timestamp'], dom: '.task .chips, .task-subs', use: 'Submitted state and your work files' },
    { path: ['students[].results[].result', 'students[].results[].taskGradingItemId'], dom: '.task .grade-pill, .task-results', use: 'Your grade result' },
    { path: ['gradingItems[].name', 'gradingItems[].max'], dom: '.task .grade-pill, .task-results', use: 'Grade names and maximum marks' },
    { path: ['submissionItems[].name', 'submissionItems[].id'], dom: '.task-upload', use: 'Submit work box items' },
    { path: ['securityOptions[].allowSubmission', 'securityOptions[].userBaseRole'], dom: '.task-upload', use: 'Whether submitting is allowed' },
    { path: 'description', dom: '.tw-instr-body', use: 'Task instructions in the window' },
  ],
  chronicle: [
    { path: 'chronicleEntries[].name', dom: '.chron-title', use: 'Chronicle entry title' },
    { path: 'chronicleEntries[].categoryName', dom: '.chron-cat', use: 'Category chip' },
    { path: ['chronicleEntries[].points', 'chronicleEntries[].rating'], dom: '.chron-points', use: 'Points or rating' },
    { path: 'chronicleEntries[].createdTimestamp', dom: '.chron-when', use: 'Date and time' },
    { path: 'chronicleEntries[].userNameCreated', dom: '.chron-author', use: 'Staff member name' },
    { path: 'chronicleEntries[].inputFields[].value', dom: '.chron-body', use: 'Entry details' },
  ],
  staff: [
    { path: ['id', 'userId'], dom: '.staff-row[data-staff-id]', use: 'Row identity' },
    { path: ['namePrefFirst', 'fn', 'firstName'], dom: '.staff-row .feed-title', use: 'Staff first name' },
    { path: ['ln', 'lastName'], dom: '.staff-row .feed-title', use: 'Staff last name' },
    { path: ['n', 'displayName'], dom: '.staff-row .feed-title', use: 'Staff display name' },
    { path: ['ii', 'displayCode', 'importIdentifier'], dom: '.staff-row .feed-meta', use: 'Staff code' },
    { path: 'pv', dom: '.staff-row .avatar img', use: 'Signed staff photo link' },
    { path: 'finish', dom: '.staff-row.former', use: 'Former staff style' },
    { path: 'phoneExtension', dom: '.profile-popover', use: 'Details card' },
    { path: ['email', 'userEmail'], dom: '.profile-popover', use: 'Details card' },
  ],
  locations: [
    { path: ['locationId', 'id'], dom: '.room[data-room-id]', use: 'Room identity' },
    { path: ['longName', 'roomName', 'locationName', 'name', 'n'], dom: '.room .feed-title', use: 'Room name' },
    { path: ['building', 'buildingName'], dom: '.room .feed-meta', use: 'Building and location details' },
    { path: 'archived', dom: '.room.archived', use: 'Archived room style' },
  ],
  terms: [
    { path: ['cy', 'n'], dom: '.wk, .tpg-cell.break, .widget', use: 'Week badge, holiday cells and week widget' },
    { path: ['s', 'f', 'id'], dom: '.wk, .tpg-cell.break, .widget', use: 'Term start and finish dates' },
  ],
  reports: [
    { path: 'cycleId', dom: '.rep-row[data-search-id], .rep-group', use: 'Report row identity and year grouping' },
    { path: 't', dom: '.rep-row .ev-name', use: 'Report title' },
    { path: 'schoolName', dom: '.rep-row .ev-meta', use: 'School name under the title' },
    { path: ['canDownload', 'asyncDownload', 'l'], dom: '.rep-row .rep-actions', use: 'Download or open buttons' },
    { path: ['generationSessionId', 'userIdForSchool', 'schoolId'], dom: '.rep-row', use: 'Report download setup' },
  ],
  docs: [
    { path: 'children[].name', dom: '.doc-tree .res-name, .doc-row .doc-name', use: 'Folder and file names' },
    { path: 'content.filename', dom: '.doc-row .doc-name', use: 'File name' },
    { path: ['content.fileAssetId', 'id'], dom: '.doc-row .btn', use: 'Download button target' },
    { path: ['createdByUsername', 'content.createdByUsername'], dom: '.doc-row .doc-meta', use: 'Shared by line' },
    { path: ['createdTimestamp', 'content.createdTimestamp'], dom: '.doc-row .doc-meta', use: 'Shared date' },
    { path: 'type', dom: '.res-folder, .res-file', use: 'Folder or file row' },
  ],
  lesson: [
    { path: 'SubjectName', dom: '.lw-hero .lw-title', use: 'Lesson window title' },
    { path: ['st', 'fn', 'start', 'finish'], dom: '.lw-hero .lw-when', use: 'Lesson start and finish time' },
    { path: ['LocationDetails.longName', 'l', 'LocationDetails.shortName'], dom: '.lw-body', use: 'Room name in the lesson window' },
    { path: ['LocationDetails.building', 'LocationDetails.seatNumber', 'LocationDetails.computerNumber'], dom: '.lw-body', use: 'Room details in the lesson window' },
    { path: ['ManagerTextReadable', 'managers[].ManagerName', 'managers[].CoveringName', 'managers[].ManagerImportIdentifier'], dom: '.d-person', use: 'Teacher names and codes' },
    { path: ['lp.name', 'plan.name'], dom: '.plan-box', use: 'Lesson plan heading' },
    { path: ['lp.fileAssetId', 'plan.fileAssetId', 'lp.wnid'], dom: '.plan-box', use: 'Lesson plan attachment' },
    { path: ['name', 'ActivityDisplayName'], dom: '.lw-hero', use: 'Class name and fallback title' },
    { path: 'RunningStatus', dom: '.lw-hero', use: 'Cancelled state' },
  ],
  classes: [
    { path: ['id', 'instanceId'], dom: '.win .lw-list, .tt .period', use: 'Lesson row identity' },
    { path: ['SubjectName', 'subjectLongName', 'name'], dom: '.lw-hero .lw-title, .tt .period', use: 'Lesson title in the window and timetable' },
    { path: ['st', 'fn', 'start', 'finish'], dom: '.lw-hero .lw-when, .tt .period', use: 'Lesson time and timetable position' },
    { path: ['LocationDetails.longName', 'l'], dom: '.lw-body, .tt .period', use: 'Room shown in the window and timetable' },
    { path: ['managers[].ManagerName', 'ManagerTextReadable'], dom: '.d-person, .tt .period', use: 'Teacher names' },
    { path: ['lp.name', 'lp.fileAssetId'], dom: '.plan-box', use: 'Lesson plan attachment' },
  ],
  classlist: [
    { path: 'id', dom: '.class-card[data-id], .win .lw-list', use: 'Class identity' },
    { path: ['name', 'importIdentifier'], dom: '.class-card .feed-title', use: 'Class name and code' },
    { path: 'subjectLongName', dom: '.class-card .feed-title, .win .lw-title', use: 'Subject name on the class card' },
  ],

  graphs: [
    { path: 'Value[].type', dom: '.graph-card .graph-item', use: 'Radar graph data' },
    { path: ['title', 'name'], dom: '.graph-card .graph-name', use: 'Graph label' },
  ],
  weather: [
    { path: 'current.temperature_2m', dom: '.wx-temp', use: 'Current temperature' },
    { path: ['current.weather_code', 'current.apparent_temperature', 'current.relative_humidity_2m', 'current.wind_speed_10m', 'current.is_day'], dom: '.wx', use: 'Current conditions line' },
    { path: ['hourly.temperature_2m[]', 'hourly.weather_code[]', 'hourly.is_day[]', 'hourly.precipitation_probability[]'], dom: '.wx-h', use: 'Next hours strip' },
    { path: ['daily.weather_code[]', 'daily.temperature_2m_max[]', 'daily.temperature_2m_min[]', 'daily.precipitation_probability_max[]'], dom: '.wx-d', use: 'Daily forecast rows' },
  ],
  geo: [
    { path: ['name', 'latitude', 'longitude', 'country'], dom: '.wx', use: 'Weather place lookup' },
  ],
};

function healthDomRules(label) {
  return HEALTH_FIELD_DOMS[label] || HEALTH_KIND_DOMS[healthMeta(label).kind] || [];
}
function healthNormalizePath(path) {
  return path.map((p, i) => typeof p === 'number' ? '[]' : (i === 0 ? String(p) : '.' + String(p))).join('');
}
function healthFieldDom(label, path) {
  const norm = healthNormalizePath(path);
  if (!norm) return null;
  let best = null, bestLen = -1;
  for (const rule of healthDomRules(label)) {
    const paths = Array.isArray(rule.path) ? rule.path : [rule.path];
    for (const p of paths) {
      if ((norm === p || norm.endsWith('.' + p)) && p.length > bestLen) { best = rule; bestLen = p.length; }
    }
  }
  return best;
}
function healthMappedFields(e) {
  const out = [], seen = new Set();
  if (!e.json || typeof e.json !== 'object') return out;
  let steps = 0;
  const walk = (v, path, depth) => {
    if (out.length >= 40 || steps > 1500 || depth > 10) return;
    steps++;
    if (v && typeof v === 'object') {
      if (Array.isArray(v)) { for (let i = 0; i < v.length && i < 40; i++) walk(v[i], [...path, i], depth + 1); }
      else { for (const [k, x] of Object.entries(v).slice(0, 80)) walk(x, [...path, k], depth + 1); }
      return;
    }
    const rule = healthFieldDom(e.label, path);
    if (!rule) return;
    const field = healthNormalizePath(path) || '(root)';
    const key = field + '|' + rule.dom;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ field, dom: rule.dom, use: rule.use });
  };
  walk(e.json, [], 0);
  return out;
}

// ---- editable copies of JSON replies ----
function healthPathKey(path) { return JSON.stringify(path); }
function healthValueAt(root, path) {
  let v = root;
  for (const p of path) { if (v == null) return undefined; v = v[p]; }
  return v;
}
function healthEditValue(orig, raw) {
  if (typeof orig === 'number') {
    const n = Number(raw);
    return String(raw).trim() !== '' && Number.isFinite(n) ? n : raw;
  }
  if (orig === null) return raw === '' ? null : raw;
  return raw;
}
function healthApplyEdits(value, edits) {
  if (!edits || !Object.keys(edits).length) return value;
  const walk = (v, path) => {
    const key = healthPathKey(path);
    if (Object.prototype.hasOwnProperty.call(edits, key)) return edits[key];
    if (Array.isArray(v)) return v.map((x, i) => walk(x, [...path, i]));
    if (v && typeof v === 'object') {
      const out = {};
      for (const [k, x] of Object.entries(v)) out[k] = walk(x, [...path, k]);
      return out;
    }
    return v;
  };
  return walk(value, []);
}
function healthEntryValue(e, { redact = false } = {}) {
  if (e.json == null) return null;
  let value = healthApplyEdits(e.json, e.edits);
  if (healthUi.hideBase64) value = healthStripBase64(value);
  if (redact) value = healthRedactValue(value);
  return value;
}
function healthEntryText(e, { redact = false } = {}) {
  if (e.json != null) return JSON.stringify(healthEntryValue(e, { redact }), null, 2);
  let text = e.text || '';
  if (healthUi.hideBase64) text = healthStripBase64Text(text);
  return redact ? healthRedactText(text) : text;
}
function healthOriginalText(e, { redact = false } = {}) {
  if (e.json != null) return JSON.stringify(healthEntryValue(e, { redact }), null, 2);
  let text = e.text || '';
  if (healthUi.hideBase64) text = healthStripBase64Text(text);
  return redact ? healthRedactText(text) : text;
}

function healthEndpoint(url) {
  try {
    const u = new URL(String(url), location.origin);
    const params = [...u.searchParams.entries()].filter(([k]) => k !== '_dc' && k !== 'sessionstate');
    const q = params.length ? '?' + params.map(([k, v]) => `${k}=${v}`).join('&') : '';
    return (u.origin === location.origin ? u.pathname : u.hostname + u.pathname) + q;
  } catch { return String(url).slice(0, 180); }
}

function healthRequestSummary(init) {
  try {
    const body = init?.body;
    if (body == null || body === '') return '';
    if (typeof body === 'string') {
      let j = null;
      try { j = JSON.parse(body); } catch { return body.slice(0, 120); }
      const pick = {};
      for (const k of ['userId', 'targetUserId', 'startDate', 'endDate', 'page', 'start', 'limit', 'academicGroupId',
        'instanceId', 'activityId', 'feedItemId', 'isRead', 'isSaved', 'reactionType', 'year', 'date', 'count', 'sort']) {
        if (j && j[k] != null) pick[k] = j[k];
      }
      if (j?.taskStudentSubmission) pick.taskSubmission = true;
      if (j?.fileId) pick.fileId = String(j.fileId).slice(0, 24) + '…';
      if (j?.addressString) pick.addressString = String(j.addressString).slice(0, 80);
      const text = JSON.stringify(pick);
      return text === '{}' ? '' : text.slice(0, 220);
    }
    if (typeof FormData !== 'undefined' && body instanceof FormData) return `FormData: ${[...body.keys()].join(', ')}`;
    return String(body).slice(0, 120);
  } catch { return ''; }
}

function healthList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.Instances)) return data.Instances;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.feedItems)) return data.feedItems;
  if (data && typeof data === 'object') {
    const lists = Object.values(data).filter(Array.isArray);
    if (lists.length) return lists.flat();
  }
  return null;
}
const healthUnwrap = data => (data && typeof data === 'object' && !Array.isArray(data) && 'd' in data) ? data.d : data;
const healthMissing = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
// True when a non-empty date value cannot be read as a date (ISO or old WCF /Date(ms)/).
function healthBadDate(value) {
  if (healthMissing(value)) return false;
  const m = /^\/Date\((-?\d+)(?:[+-]\d+)?\)\/$/.exec(String(value).trim());
  return isNaN(m ? new Date(Number(m[1])) : new Date(value));
}
const healthCount = (list, fn) => list.reduce((n, x) => n + (fn(x) ? 1 : 0), 0);

function healthShape(label, data, status, ok) {
  const meta = healthMeta(label);
  const kind = meta.kind;
  if (!ok) return { state: 'fail', notes: [status ? `HTTP ${status}` : 'Request failed'] };
  if (data == null) {
    if (['write', 'upload', 'text', 'raw', 'file'].includes(kind)) return { state: 'ok', notes: ['Request accepted'] };
    return { state: 'fail', notes: ['Response had no body or was not JSON'] };
  }
  const root = healthUnwrap(data);
  const list = healthList(root);
  const notes = [];
  let hasWarn = false;
  const warn = msg => { hasWarn = true; notes.push(msg); };

  if (kind === 'write') return { state: 'ok', notes: ['Write request accepted'] };
  if (kind === 'upload') return { state: 'ok', notes: ['Upload response received'] };
  if (kind === 'file') return { state: 'ok', notes: ['File request completed'] };
  if (kind === 'raw') return { state: 'ok', notes: ['HTML page received'] };
  if (kind === 'text') return { state: 'ok', notes: [`Text response${typeof root === 'string' ? ` (${root.length} chars)` : ''}`] };

  if (kind === 'events') {
    if (!list) return { state: 'fail', notes: ['Expected a list of events'] };
    notes.push(`${list.length} events`);
    const noId = healthCount(list, e => healthMissing(e?.instanceId ?? e?.id ?? e?.eventId));
    const noTime = healthCount(list, e => healthMissing(e?.start ?? e?.startDate ?? e?.eventStart) || healthMissing(e?.finish ?? e?.end ?? e?.finishDate ?? e?.endDate));
    const noTitle = healthCount(list, e => healthMissing(e?.subjectLongName ?? e?.title ?? e?.name));
    const badDate = healthCount(list, e => healthBadDate(e?.start ?? e?.startDate ?? e?.eventStart));
    if (noId) warn(`${noId} events have no id/instanceId`);
    if (noTime) warn(`${noTime} events have no start or finish`);
    if (noTitle) warn(`${noTitle} events have no title or subject`);
    if (badDate) warn(`${badDate} events have a start date that cannot be read`);
  } else if (kind === 'clubs') {
    if (!list) return { state: 'fail', notes: ['Expected a list of clubs'] };
    notes.push(`${list.length} clubs`);
    const noId = healthCount(list, c => healthMissing(c?.id ?? c?.clubId ?? c?.instanceId));
    const noName = healthCount(list, c => healthMissing(c?.name ?? c?.title ?? c?.clubName));
    const badDate = healthCount(list, c => healthBadDate(c?.start ?? c?.startDate ?? c?.nextSession ?? c?.date));
    if (noId) warn(`${noId} clubs have no id/clubId`);
    if (noName) warn(`${noName} clubs have no name`);
    if (badDate) warn(`${badDate} clubs have a start date that cannot be read`);
  } else if (kind === 'tasks') {
    if (!list) return { state: 'fail', notes: ['Expected a list of tasks'] };
    notes.push(`${list.length} tasks`);
    const noName = healthCount(list, t => healthMissing(t?.name ?? t?.taskTitleOnReport));
    const noStudents = healthCount(list, t => !Array.isArray(t?.students));
    const noDue = healthCount(list, t => healthMissing(t?.dueDateTimestamp));
    if (noName) warn(`${noName} tasks have an empty name`);
    if (noStudents) warn(`${noStudents} tasks have no students list`);
    if (noDue) warn(`${noDue} tasks have no due date`);
  } else if (kind === 'feed') {
    if (!list) return { state: 'fail', notes: ['Expected a list of feed items'] };
    notes.push(`${list.length} feed items`);
    const noId = healthCount(list, i => healthMissing(i?.feedItemId ?? i?.id));
    const noBody = healthCount(list, i => healthMissing(i?.itemContent));
    const noDate = healthCount(list, i => healthMissing(i?.createdTimestamp));
    if (noId) warn(`${noId} items have no feedItemId`);
    if (noBody) warn(`${noBody} items have no itemContent`);
    if (noDate) warn(`${noDate} items have no createdTimestamp`);
  } else if (kind === 'chronicle') {
    if (!list) return { state: 'fail', notes: ['Expected chronicle entries'] };
    let entries = 0, bad = 0;
    for (const g of list) {
      const row = g?.chronicleEntries;
      if (!Array.isArray(row)) { bad++; continue; }
      entries += row.length;
    }
    notes.push(`${entries} chronicle entries`);
    if (bad) warn(`${bad} chronicle groups have no chronicleEntries list`);
  } else if (kind === 'staff') {
    if (!list) return { state: 'fail', notes: ['Expected a list of staff'] };
    notes.push(`${list.length} staff`);
    const noId = healthCount(list, s => healthMissing(s?.id ?? s?.userId));
    const noName = healthCount(list, s => healthMissing(s?.firstName) && healthMissing(s?.lastName) && healthMissing(s?.displayName) && healthMissing(s?.importIdentifier));
    if (noId) warn(`${noId} staff have no id`);
    if (noName) warn(`${noName} staff have no name fields`);
  } else if (kind === 'locations') {
    if (!list) return { state: 'fail', notes: ['Expected a list of locations'] };
    notes.push(`${list.length} locations`);
    const noId = healthCount(list, l => healthMissing(l?.locationId ?? l?.id));
    const noName = healthCount(list, l => healthMissing(l?.locationName ?? l?.name ?? l?.longName));
    if (noId) warn(`${noId} locations have no id`);
    if (noName) warn(`${noName} locations have no name`);
  } else if (kind === 'terms') {
    if (!list) return { state: 'fail', notes: ['Expected a list of terms'] };
    notes.push(`${list.length} terms`);
    const bad = healthCount(list, t => healthMissing(t?.cy) || healthMissing(t?.n) || healthMissing(t?.s) || healthMissing(t?.f));
    if (bad) warn(`${bad} terms are missing cy/n/s/f`);
  } else if (kind === 'reports') {
    if (!list) return { state: 'fail', notes: ['Expected a list of reports'] };
    notes.push(`${list.length} report rows`);
    const bad = healthCount(list, r => healthMissing(r?.cycleId));
    const noTitle = healthCount(list, r => healthMissing(r?.t ?? r?.title ?? r?.name));
    const noSchool = healthCount(list, r => healthMissing(r?.schoolId));
    const noUser = healthCount(list, r => healthMissing(r?.userIdForSchool ?? r?.userId));
    const badSession = healthCount(list, r => !healthMissing(r?.generationSessionId) && !/^[\w-]{8,64}$/.test(String(r.generationSessionId).trim()));
    if (bad) warn(`${bad} reports have no cycleId`);
    if (noTitle) warn(`${noTitle} reports have no title`);
    if (noSchool) warn(`${noSchool} reports have no schoolId`);
    if (noUser) warn(`${noUser} reports have no userId`);
    if (badSession) warn(`${badSession} reports have an unusable generationSessionId`);
  } else if (kind === 'reportQueue') {
    const session = typeof root === 'string' ? root.trim()
      : root && typeof root === 'object' ? String(root.generationSessionId ?? root.sessionId ?? root.id ?? '').trim() : '';
    const valid = /^[\w-]{8,64}$/.test(session);
    notes.push(valid ? 'Queue returned a session id' : 'Queue reply has no usable session id');
    if (!valid) warn('Expected a session id string or object with generationSessionId');
  } else if (kind === 'docs') {
    if (!root || typeof root !== 'object') return { state: 'fail', notes: ['Expected a documentation tree object'] };
    const bad = !Array.isArray(root.children);
    if (bad) warn('Root documentation node has no children array');
    let count = 0;
    const walk = nodes => { for (const n of nodes || []) { count++; if (Array.isArray(n?.children)) walk(n.children); } };
    walk(root.children);
    notes.push(`${count} nodes`);
  } else if (kind === 'lesson') {
    if (!root || typeof root !== 'object' || Array.isArray(root)) return { state: 'fail', notes: ['Expected one lesson object'] };
    if (healthMissing(root.id)) warn('Lesson has no id');
    if (healthMissing(root.SubjectName)) warn('Lesson has no SubjectName');
    if (!Array.isArray(root.managers)) warn('Lesson has no managers list');
    if (healthMissing(root.LocationDetails)) warn('Lesson has no LocationDetails');
  } else if (kind === 'classes') {
    const rows = healthList(root);
    if (!rows) return { state: 'fail', notes: ['Expected a class lesson list'] };
    notes.push(`${rows.length} lessons`);
    const bad = healthCount(rows, r => healthMissing(r?.id));
    const noMgr = healthCount(rows, r => !Array.isArray(r?.managers));
    if (bad) warn(`${bad} lessons have no id`);
    if (noMgr) warn(`${noMgr} lessons have no managers list`);
  } else if (kind === 'classlist') {
    if (!list) return { state: 'fail', notes: ['Expected a class list'] };
    notes.push(`${list.length} classes`);
    const bad = healthCount(list, c => healthMissing(c?.id));
    const noName = healthCount(list, c => healthMissing(c?.subjectLongName ?? c?.name));
    if (bad) warn(`${bad} classes have no id`);
    if (noName) warn(`${noName} classes have no subject name`);
  } else if (kind === 'graphs') {
    if (!list) return { state: 'fail', notes: ['Expected graph groups'] };
    let count = 0;
    for (const g of list) for (const row of g?.Value ?? []) if (row?.type === 'radar' && Array.isArray(row.graphData)) count++;
    notes.push(`${count} radar graphs`);
    if (!count) warn('No radar graphs found in response');
  } else if (kind === 'weather') {
    if (!root || typeof root !== 'object') return { state: 'fail', notes: ['Expected a weather object'] };
    if (!root.current) warn('Weather reply has no current block');
    if (!root.daily) warn('Weather reply has no daily block');
    if (!root.hourly) warn('Weather reply has no hourly block');
    notes.push('Weather data received');
  } else if (kind === 'geo') {
    if (!list) return { state: 'fail', notes: ['Expected geocoding results'] };
    notes.push(`${list.length} places`);
    if (!list.length) warn('No place matched');
  } else if (kind === 'list-generic') {
    if (!list) return { state: 'ok', notes: [`Object response (${Object.keys(root || {}).length} fields)`] };
    notes.push(`${list.length} items`);
  } else {
    if (root && typeof root === 'object') notes.push(`Object response (${Object.keys(root).length} fields)`);
    else notes.push(typeof root === 'string' ? `Text response (${root.length} chars)` : 'Response received');
  }
  return { state: hasWarn ? 'warn' : 'ok', notes };
}

function healthSchedulePrune() {
  if (healthPruneTimer) return;
  if (!healthLog.entries.length && !healthOriginal.entries.length) return;
  healthPruneTimer = setTimeout(() => { healthPruneTimer = 0; healthPrune(); }, 30 * 1000);
}
function healthPrune(now = Date.now(), silent = false) {
  let removed = 0;
  if (healthLog.entries.length) {
    const before = healthLog.entries.length;
    healthLog.entries = healthLog.entries.filter(e => now - e.time <= HEALTH_TTL_MS);
    removed += before - healthLog.entries.length;
  }
  if (healthOriginal.entries.length) {
    const before = healthOriginal.entries.length;
    healthOriginal.entries = healthOriginal.entries.filter(e => now - (e.lastAt || 0) <= HEALTH_TTL_MS);
    removed += before - healthOriginal.entries.length;
    if (removed) {
      const paths = new Set(healthOriginal.entries.map(e => e.path));
      for (const p of [...healthUi.originalOpen]) if (!paths.has(p)) healthUi.originalOpen.delete(p);
    }
  }
  healthSchedulePrune();
  if (removed && !silent) healthNotify();
  return removed;
}
function healthPush(entry) {
  healthPrune(Date.now(), true);
  healthLog.entries.unshift(entry);
  if (healthLog.entries.length > HEALTH_MAX) healthLog.entries.length = HEALTH_MAX;
  healthSchedulePrune();
  healthNotify();
}
function healthNotify() {
  for (const fn of healthLog.listeners) { try { fn(); } catch { /* ignore */ } }
}

// ---- requests seen while the original Compass view is open ----
// Resource timing gives the paths and timings. While the original view is open we
// also wrap the page's fetch/XHR in the page's own world, so the last response body
// is kept for the endpoint row (pretty JSON tree or the raw text).
const HEALTH_ORIGINAL_MAX = 120;
const healthOriginal = {
  active: false, entries: [], observer: null, timer: 0, startedAt: 0, seen: new Set(),
  hooked: false, hookTried: false, mainHook: false,
};
function healthOriginalReport(kind, info, status, ok, ms, text, error) {
  if (!healthOriginal.active) return;
  let u;
  try { u = new URL(String(info?.url || ''), location.href); } catch { return; }
  if (u.origin !== location.origin) return;
  const path = u.pathname, raw = u.href;
  let item = healthOriginal.entries.find(e => e.path === path);
  if (!item) {
    item = { path, endpoint: healthEndpoint(raw), label: healthLabelFor(path), initiator: kind === 'xhr' ? 'xmlhttprequest' : 'fetch', count: 0, duration: 0, lastAt: Date.now() };
    healthOriginal.entries.unshift(item);
    if (healthOriginal.entries.length > HEALTH_ORIGINAL_MAX) healthOriginal.entries.length = HEALTH_ORIGINAL_MAX;
  }
  const code = Number(status) || 0;
  item.count++;
  item.endpoint = healthEndpoint(raw);
  item.label = healthLabelFor(path);
  item.lastAt = Date.now();
  item.method = String(info?.method || item.method || 'GET').toUpperCase();
  const sent = typeof info?.body === 'string' ? info.body : '';
  if (sent) item.request = healthRequestSummary({ body: sent });
  item.status = code;
  item.ok = !!ok && code >= 200 && code < 400;
  item.duration = Math.round(Number(ms) || 0);
  item.error = error ? String(error).slice(0, 300) : '';
  const rawText = typeof text === 'string' ? text : '';
  item.bytes = rawText.length;
  item.text = rawText.length > 60000 ? rawText.slice(0, 60000) : rawText;
  item.json = null;
  if (rawText && rawText.length <= 400000) {
    try { item.json = healthLimitJson(JSON.parse(rawText)); } catch { /* not JSON */ }
  }
  item.captured = true;
  item.lastAt = Date.now();
  item.edits = null;
  item.treeState = null;
  healthNotify();
}
// The page-world hook (installed by background.js through browser.scripting) posts each
// captured reply here, so responses are visible even in an isolated content-script world.
function healthOriginalPageMessage(ev) {
  const d = ev?.data;
  if (!d || d.__complusHealth !== true) return;
  const info = {
    url: typeof d.url === 'string' ? d.url : '',
    method: typeof d.method === 'string' ? d.method : 'GET',
    body: typeof d.body === 'string' ? d.body.slice(0, 10000) : '',
  };
  const text = typeof d.text === 'string' ? d.text.slice(0, 400000) : '';
  healthOriginalReport(d.kind === 'xhr' ? 'xhr' : 'fetch', info, Number(d.status) || 0, !!d.ok,
    Number(d.ms) || 0, text, typeof d.error === 'string' ? d.error.slice(0, 300) : '');
}
if (typeof window !== 'undefined') window.addEventListener('message', healthOriginalPageMessage);
function healthOriginalInstallSameWorldHooks() {
  if (window.__bcOriginalHooked) return true;
  window.__bcOriginalHooked = true;
  const abs = url => { try { return new URL(String(url), document.baseURI).href; } catch { return String(url); } };
  const report = (kind, info, status, ok, ms, text, error) => {
    try { healthOriginalReport(kind, info, status, ok, ms, text, error); } catch { /* ignore */ }
  };
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (input, init) {
      if (!healthOriginal.active) return origFetch.apply(this, arguments);
      const info = { url: '', method: 'GET', body: '' };
      try {
        info.url = abs(input && typeof input === 'object' && 'url' in input ? input.url : input);
        info.method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        const b = init && init.body;
        if (typeof b === 'string') info.body = b;
      } catch { /* ignore */ }
      const started = performance.now();
      return origFetch.apply(this, arguments).then(res => {
        try {
          const copy = res.clone();
          copy.text().then(
            text => report('fetch', info, res.status, res.ok, Math.round(performance.now() - started), text, ''),
            () => report('fetch', info, res.status, res.ok, Math.round(performance.now() - started), '', 'Could not read response body'));
        } catch { /* ignore */ }
        return res;
      }, err => {
        report('fetch', info, 0, false, Math.round(performance.now() - started), '', String((err && err.message) || err));
        throw err;
      });
    };
  }
  const XHR = window.XMLHttpRequest;
  if (XHR?.prototype && !XHR.prototype.__bcOriginalHooked) {
    const proto = XHR.prototype;
    proto.__bcOriginalHooked = true;
    const origOpen = proto.open, origSend = proto.send;
    proto.open = function (method, url) {
      try { this.__bcInfo = { url: abs(url), method: String(method || 'GET').toUpperCase(), body: '' }; } catch { /* ignore */ }
      return origOpen.apply(this, arguments);
    };
    proto.send = function (body) {
      try {
        const xhr = this, info = this.__bcInfo || { url: '', method: 'GET', body: '' };
        if (typeof body === 'string') info.body = body;
        if (healthOriginal.active) {
          const started = performance.now();
          xhr.addEventListener('loadend', () => {
            let text = '', error = '';
            try {
              if (!xhr.responseType || xhr.responseType === 'text') text = xhr.responseText || '';
              else if (xhr.responseType === 'json') text = xhr.response == null ? '' : JSON.stringify(xhr.response);
            } catch { error = 'Could not read response body'; }
            if (!xhr.status) error = error || 'Request failed';
            report('xhr', info, xhr.status, xhr.status >= 200 && xhr.status < 400, Math.round(performance.now() - started), text, error);
          });
        }
      } catch { /* ignore */ }
      return origSend.apply(this, arguments);
    };
  }
  return true;
}

// Firefox content-script sandbox: wrap the page's fetch/XHR through wrappedJSObject
// and exportFunction (no eval, so a strict page CSP does not block it).
function healthOriginalInstallXrayHooks(w) {
  const abs = url => { try { return new URL(String(url), w.location?.href || location.href).href; } catch { return String(url); } };
  const report = (kind, info, status, ok, ms, text, error) => {
    try { healthOriginalReport(kind, info, status, ok, ms, typeof text === 'string' ? text : String(text ?? ''), error || ''); } catch { /* ignore */ }
  };
  if (typeof w.fetch === 'function') {
    const origFetch = exportFunction(w.fetch, w);
    const pageFetch = function (input, init) {
      const args = arguments;
      let info = { url: '', method: 'GET', body: '' };
      try {
        info = {
          url: abs(input && typeof input === 'object' && 'url' in input ? input.url : input),
          method: String((init && init.method) || (input && input.method) || 'GET').toUpperCase(), body: '',
        };
        const b = init && init.body;
        if (typeof b === 'string') info.body = b;
      } catch { /* ignore */ }
      // Return a Promise from the page's own compartment; a content-script Promise
      // or a page Promise passed straight through is restricted for the page.
      return new w.Promise(exportFunction(function (resolve, reject) {
        let p;
        try { p = origFetch.apply(w, args); } catch (e) { reject(e); return; }
        if (!healthOriginal.active) {
          p.then(exportFunction(function (res) { resolve(res); return undefined; }, w),
            exportFunction(function (err) { reject(err); return undefined; }, w));
          return;
        }
        const started = performance.now();
        p.then(exportFunction(function (res) {
          try {
            const copy = res.clone();
            copy.text().then(exportFunction(function (text) {
              report('fetch', info, res.status, res.ok, Math.round(performance.now() - started), text, '');
            }, w), exportFunction(function () {
              report('fetch', info, res.status, res.ok, Math.round(performance.now() - started), '', 'Could not read response body');
            }, w));
          } catch (e) {
            report('fetch', info, res.status, res.ok, Math.round(performance.now() - started), '', 'Could not read response body');
          }
          resolve(res);
          return undefined;
        }, w), exportFunction(function (err) {
          report('fetch', info, 0, false, Math.round(performance.now() - started), '', String((err && err.message) || err));
          reject(err);
          return undefined;
        }, w));
      }, w));
    };
    exportFunction(pageFetch, w, { defineAs: 'fetch' });
  }
  if (w.XMLHttpRequest?.prototype) {
    const proto = w.XMLHttpRequest.prototype;
    const infoMap = new WeakMap();
    const origOpen = exportFunction(proto.open, w);
    const origSend = exportFunction(proto.send, w);
    proto.open = exportFunction(function (method, url) {
      try { infoMap.set(this, { url: abs(url), method: String(method || 'GET').toUpperCase(), body: '' }); } catch { /* ignore */ }
      return origOpen.apply(this, arguments);
    }, w);
    proto.send = exportFunction(function (body) {
      try {
        const xhr = this;
        const info = infoMap.get(xhr) || { url: '', method: 'GET', body: '' };
        if (typeof body === 'string') info.body = body;
        if (healthOriginal.active) {
          const started = performance.now();
          xhr.addEventListener('loadend', exportFunction(function () {
            let text = '', error = '';
            try {
              if (!xhr.responseType || xhr.responseType === 'text') text = xhr.responseText || '';
              else if (xhr.responseType === 'json') text = xhr.response == null ? '' : JSON.stringify(xhr.response);
            } catch { error = 'Could not read response body'; }
            if (!xhr.status) error = error || 'Request failed';
            report('xhr', info, xhr.status, xhr.status >= 200 && xhr.status < 400, Math.round(performance.now() - started), text, error);
          }, w));
        }
      } catch (e) {
        try { console.warn('[Complus] XHR capture failed:', e?.message ?? e); } catch { /* ignore */ }
      }
      return origSend.apply(this, arguments);
    }, w);
  }
  return true;
}

function healthOriginalInstallHooks() {
  if (healthOriginal.hookTried) return healthOriginal.hooked;
  healthOriginal.hookTried = true;
  try {
    const w = window.wrappedJSObject;
    if (w === window) {
      // Preview page: the scripts run in the page's own world already.
      healthOriginal.hooked = healthOriginalInstallSameWorldHooks();
    } else if (typeof browser !== 'undefined' && browser.runtime?.sendMessage) {
      // Extension page: wrap the real page fetch/XHR in the MAIN world from the background helper.
      healthOriginal.mainHook = true;
      healthOriginal.hooked = true;
      Promise.resolve(browser.runtime.sendMessage({ type: 'originalHook', active: true })).then(res => {
        if (!res?.ok) {
          healthOriginal.mainHook = false;
          healthOriginal.hooked = false;
          healthOriginal.hookTried = false;
        }
      }).catch(() => {
        healthOriginal.mainHook = false;
        healthOriginal.hooked = false;
        healthOriginal.hookTried = false;
      });
    } else if (typeof exportFunction === 'function' && w && w !== window) {
      healthOriginal.hooked = healthOriginalInstallXrayHooks(w);
    } else {
      healthOriginal.hooked = healthOriginalInstallSameWorldHooks();
    }
  } catch (err) {
    healthOriginal.hooked = false;
    try { console.warn('[Complus] original view response capture unavailable:', err?.message ?? err); } catch { /* ignore */ }
  }
  return healthOriginal.hooked;
}
function healthOriginalAdd(list) {
  if (!healthOriginal.active) return;
  let changed = false;
  for (const r of list || []) {
    if (!r) continue;
    if (Number(r.startTime) < healthOriginal.startedAt) continue;
    const raw = String(r.name || '');
    let u;
    try { u = new URL(raw, location.origin); } catch { continue; }
    if (u.origin !== location.origin) continue;
    const path = u.pathname;
    const initiator = String(r.initiatorType || '').toLowerCase();
    const looksService = /\/Services\//i.test(path) || /\.svc(\/|$)/i.test(path);
    if (!looksService && initiator !== 'xmlhttprequest' && initiator !== 'fetch') continue;
    // With the page hooks installed, XHR/fetch are already counted with their responses.
    if (healthOriginal.hooked && (initiator === 'xmlhttprequest' || initiator === 'fetch')) continue;
    const key = `${r.startTime}|${r.duration}|${raw}`;
    if (healthOriginal.seen.has(key)) continue;
    healthOriginal.seen.add(key);
    if (healthOriginal.seen.size > 4000) {
      const it = healthOriginal.seen.values();
      for (let i = 0; i < 1000; i++) healthOriginal.seen.delete(it.next().value);
    }
    let item = healthOriginal.entries.find(e => e.path === path);
    if (!item) {
      item = { path, endpoint: healthEndpoint(raw), label: healthLabelFor(path), initiator: initiator || 'request', count: 0, duration: 0, captured: false, lastAt: Date.now() };
      healthOriginal.entries.unshift(item);
      if (healthOriginal.entries.length > HEALTH_ORIGINAL_MAX) healthOriginal.entries.length = HEALTH_ORIGINAL_MAX;
    }
    item.count++;
    item.endpoint = healthEndpoint(raw);
    item.duration = Math.round(Number(r.duration) || 0);
    item.lastAt = Date.now();
    changed = true;
  }
  if (changed) { healthSchedulePrune(); healthNotify(); }
}
function healthStartOriginalCapture() {
  if (healthOriginal.active) return;
  healthPrune(Date.now(), true);
  healthOriginal.active = true;
  healthOriginal.startedAt = performance.now();
  healthOriginalInstallHooks();
  const scan = () => {
    if (!healthOriginal.active) return;
    try { healthOriginalAdd(performance.getEntriesByType('resource')); } catch { /* ignore */ }
  };
  try {
    healthOriginal.observer = new PerformanceObserver(list => {
      if (healthOriginal.active) healthOriginalAdd(list.getEntries());
    });
    healthOriginal.observer.observe({ type: 'resource', buffered: false });
  } catch { healthOriginal.observer = null; }
  healthOriginal.timer = setInterval(scan, 1000);
  healthNotify();
}
function healthStopOriginalCapture() {
  if (!healthOriginal.active) return;
  try { healthOriginalAdd(performance.getEntriesByType('resource')); } catch { /* ignore */ }
  healthOriginal.active = false;
  if (healthOriginal.mainHook) {
    try { Promise.resolve(browser.runtime.sendMessage({ type: 'originalHook', active: false })).catch(() => {}); } catch { /* ignore */ }
  }
  try { healthOriginal.observer?.disconnect(); } catch { /* ignore */ }
  healthOriginal.observer = null;
  clearInterval(healthOriginal.timer);
  healthOriginal.timer = 0;
  healthNotify();
}

// Logs an external (background) fetch reply at the caller, e.g. the weather service.
function healthRecordExternal(label, url, { ok = true, status = 200, data = null, error = '', ms = 0, meta = {} } = {}) {
  const entry = {
    id: ++healthLog.seq, time: Date.now(), label, endpoint: healthEndpoint(url), method: meta.method || 'GET',
    status, ok: !!ok && status >= 200 && status < 400, duration: Math.round(ms), request: meta.request || '',
    json: data == null ? null : healthLimitJson(data), text: '', bytes: data ? JSON.stringify(data).length : 0, error: error || '',
    file: !!meta.file, shape: { state: 'pending', notes: [] },
    consumers: healthMeta(label).consumers, selectors: healthMeta(label).selectors, page: healthMeta(label).page,
  };
  entry.shape = healthShape(label, data, entry.status, entry.ok);
  healthPush(entry);
  return entry;
}

// Calls fetch, records the request and reply, then returns the same Response so callers behave as before.
async function netFetch(label, url, init, meta = {}) {
  const info = healthMeta(label);
  const started = performance.now();
  const method = String(init?.method || 'GET').toUpperCase();
  const endpoint = healthEndpoint(url);
  const request = meta.request || healthRequestSummary(init);
  const base = {
    label, endpoint, method, request, file: !!(meta.file || info.file),
    consumers: info.consumers, selectors: info.selectors, page: info.page,
  };
  try {
    const res = await fetch(url, init);
    const ms = Math.round(performance.now() - started);
    const entry = {
      ...base, id: ++healthLog.seq, time: Date.now(), status: res.status, ok: res.ok,
      duration: ms, json: null, text: '', bytes: null, error: '',
      shape: { state: res.ok ? 'pending' : 'fail', notes: res.ok ? [] : [`HTTP ${res.status}`] },
    };
    healthPush(entry);
    const skipBody = meta.noBody || info.noBody;
    if (!skipBody) {
      const ct = (res.headers?.get?.('content-type') || '').toLowerCase();
      const wantBody = ct.includes('json') || /\/Services\//.test(endpoint) || info.kind === 'upload' || info.kind === 'write';
      if (wantBody) {
        res.clone().text().then(text => {
          entry.bytes = text.length;
          entry.text = text.length > 60000 ? text.slice(0, 60000) : text;
          if (text) {
            try { entry.json = healthLimitJson(JSON.parse(text)); } catch { /* not JSON */ }
          }
          entry.shape = healthShape(label, entry.json, res.status, res.ok);
          healthNotify();
        }).catch(err => {
          entry.shape = { state: res.ok ? 'warn' : 'fail', notes: [`Could not read response body: ${err?.message || err}`] };
          healthNotify();
        });
      } else {
        entry.shape = healthShape(label, null, res.status, res.ok);
        healthNotify();
      }
    } else {
      entry.shape = { state: res.ok ? 'ok' : 'fail', notes: [res.ok ? 'File request completed' : `HTTP ${res.status}`] };
      healthNotify();
    }
    return res;
  } catch (err) {
    const ms = Math.round(performance.now() - started);
    const aborted = err?.name === 'AbortError';
    const entry = {
      ...base, id: ++healthLog.seq, time: Date.now(), status: 0, ok: false, duration: ms,
      json: null, text: '', bytes: null, error: aborted ? 'Request was cancelled' : String(err?.message || err),
      shape: { state: 'fail', notes: [aborted ? 'Request was cancelled' : String(err?.message || err)] },
    };
    healthPush(entry);
    throw err;
  }
}

// ---- sanitising for export ----
const HEALTH_SECRET_KEY = /^(verify|token|access_?token|refresh_?token|session|sessionid|signature|sig|password|secret|guid|requestguid|email|useremail|auth|authorization|apikey|key)$/i;
const HEALTH_EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
function healthRedactText(value) {
  return String(value ?? '')
    .replace(/([?&](?:verify|token|guid|requestguid|signature|sig|session|sessionid|key|auth)=)[^&#\s"']+/gi, '$1[redacted]')
    .replace(HEALTH_EMAIL_RE, '[redacted email]');
}
function healthRedactValue(value, depth = 0) {
  if (depth > 8) return '[depth limit]';
  if (typeof value === 'string') {
    const s = healthRedactText(value);
    return s.length > 4000 ? s.slice(0, 4000) + '…' : s;
  }
  if (Array.isArray(value)) return value.slice(0, 300).map(x => healthRedactValue(x, depth + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value).slice(0, 300)) {
      out[k] = HEALTH_SECRET_KEY.test(k) && v != null && v !== '' ? '[redacted]' : healthRedactValue(v, depth + 1);
    }
    return out;
  }
  return value;
}
// Short, redacted summary of a request body for the log row and the Sent detail.
function healthRequestText(value) {
  const raw = String(value ?? '');
  if (!raw.trim()) return '';
  let text = raw;
  try { text = JSON.stringify(healthRedactValue(JSON.parse(raw))); } catch { text = healthRedactText(raw); }
  return text.length > 200 ? text.slice(0, 200) + '…' : text;
}
function healthExport() {
  healthPrune(Date.now(), true);
  return {
    app: 'complus', kind: 'health-log', backup: 1,
    version: browser.runtime.getManifest().version, exported: new Date().toISOString(),
    entries: healthLog.entries.map(e => ({
      id: e.id, time: new Date(e.time).toISOString(), label: e.label, method: e.method,
      endpoint: healthRedactText(e.endpoint), status: e.status, ok: e.ok, duration: e.duration,
      bytes: e.bytes, request: healthRedactText(e.request), error: healthRedactText(e.error),
      consumers: e.consumers, selectors: e.selectors, shape: e.shape,
      json: healthEntryValue(e, { redact: true }),
      text: e.json == null && e.text ? healthEntryText(e, { redact: true }).slice(0, 4000) : undefined,
    })),
    originalCompass: healthOriginal.entries.map(e => ({
      path: e.path, endpoint: healthRedactText(e.endpoint), initiator: e.initiator, count: e.count, lastMs: e.duration,
      method: e.method || undefined, status: e.captured ? e.status : undefined, ok: e.captured ? e.ok : undefined,
      bytes: e.captured ? e.bytes : undefined, request: e.request ? healthRedactText(e.request) : undefined,
      error: e.error ? healthRedactText(e.error) : undefined,
      json: e.captured && e.json != null ? healthEntryValue(e, { redact: true }) : undefined,
      text: e.captured && e.json == null && e.text ? healthOriginalText(e, { redact: true }).slice(0, 4000) : undefined,
    })),
  };
}

function copyButtonText(btn, text, idle) {
  const done = ok => {
    btn.textContent = ok ? 'Copied' : 'Copy failed';
    clearTimeout(btn._copyTimer);
    btn._copyTimer = setTimeout(() => { btn.textContent = idle; }, 1600);
  };
  try { navigator.clipboard.writeText(text).then(() => done(true), () => done(false)); }
  catch { done(false); }
}

function buildJsonTree(e) {
  const value = healthEntryValue(e);
  const tree = el('div', 'res-tree health-json-tree');
  const buildLeaf = (key, path, val) => {
    const row = el('div', 'res-file health-json-row');
    const keyEl = el('span', 'health-json-key', key);
    keyEl.title = key;
    row.append(keyEl);
    const pathKey = healthPathKey(path);
    const origVal = healthValueAt(e.json, path);
    const origDisplay = healthUi.hideBase64 ? healthStripBase64(origVal) : origVal;
    const edited = !!(e.edits && Object.prototype.hasOwnProperty.call(e.edits, pathKey));
    row.classList.toggle('edited', edited);
    const resetBtn = el('button', 'btn small health-json-reset');
    resetBtn.append(iconNode('refresh'));
    resetBtn.type = 'button';
    resetBtn.title = 'Reset this value';
    resetBtn.hidden = !edited;
    const saveEdit = raw => {
      e.edits ??= {};
      e.edits[pathKey] = raw;
      row.classList.add('edited');
      resetBtn.hidden = false;
    };
    let input;
    let boolText = null;
    if (typeof origVal === 'boolean') {
      const wrap = el('label', 'health-json-bool');
      input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = !!val;
      boolText = el('span', '', String(!!val));
      wrap.append(input, boolText);
      input.addEventListener('change', () => {
        boolText.textContent = String(input.checked);
        saveEdit(input.checked);
      });
      row.append(wrap);
    } else {
      const longText = typeof val === 'string' && (val.length > 80 || val.includes('\n'));
      input = document.createElement(longText ? 'textarea' : 'input');
      if (longText) input.rows = 2;
      else input.type = 'text';
      input.className = 'health-json-input' + (typeof origVal === 'number' ? ' health-json-number' : '');
      input.value = val == null ? '' : String(val);
      if (val == null) input.placeholder = 'null';
      input.title = 'Edit this value to remove personal information';
      input.addEventListener('input', () => saveEdit(healthEditValue(origVal, input.value)));
      row.append(input);
    }
    for (const k of ['keydown', 'keyup', 'keypress']) input.addEventListener(k, ev => ev.stopPropagation());
    const hit = healthFieldDom(e.label, path);
    if (hit) {
      const badge = el('span', 'health-json-dom', hit.dom);
      badge.title = `${hit.dom} — ${hit.use}`;
      row.append(badge);
    }
    resetBtn.onclick = ev => {
      ev.stopPropagation();
      if (e.edits) delete e.edits[pathKey];
      row.classList.remove('edited');
      resetBtn.hidden = true;
      if (typeof origVal === 'boolean') { input.checked = !!origDisplay; boolText.textContent = String(!!origDisplay); }
      else input.value = origDisplay == null ? '' : String(origDisplay);
    };
    row.append(resetBtn);
    return row;
  };
  const buildNode = (key, path, val, depth) => {
    if (!val || typeof val !== 'object') return buildLeaf(key, path, val);
    const folder = el('div', 'res-folder');
    const head = el('button', 'res-head');
    head.type = 'button';
    const chev = el('span', 'tg-chev');
    chev.append(iconNode('down'));
    const children = Array.isArray(val) ? val : Object.entries(val);
    const countText = Array.isArray(val)
      ? `${val.length} item${val.length === 1 ? '' : 's'}`
      : `${children.length} field${children.length === 1 ? '' : 's'}`;
    head.append(chev, el('span', 'res-name health-json-key', key), el('span', 'muted res-count', countText));
    const body = el('div', 'res-body');
    const folderKey = healthPathKey(path);
    const hasState = !!e.treeState && Object.prototype.hasOwnProperty.call(e.treeState, folderKey);
    const open = hasState ? !!e.treeState[folderKey] : depth <= 0;
    body.hidden = !open;
    const fill = () => {
      if (body.dataset.built) return;
      body.dataset.built = '1';
      if (Array.isArray(val)) val.forEach((x, i) => body.append(buildNode(`[${i}]`, [...path, i], x, depth + 1)));
      else children.forEach(([k, x]) => body.append(buildNode(k, [...path, k], x, depth + 1)));
    };
    head.setAttribute('aria-expanded', String(open));
    if (open) fill();
    head.onclick = () => {
      const show = body.hidden;
      e.treeState ??= {};
      e.treeState[folderKey] = show;
      if (show) fill();
      head.setAttribute('aria-expanded', String(show));
      slideToggle(body, show);
    };
    folder.append(head, body);
    return folder;
  };
  if (value && typeof value === 'object') {
    const entries = Array.isArray(value)
      ? value.map((x, i) => [`[${i}]`, [i], x])
      : Object.entries(value).map(([k, x]) => [k, [k], x]);
    for (const [k, p, x] of entries) tree.append(buildNode(k, p, x, 0));
  } else tree.append(buildLeaf('value', [], value));
  return tree;
}

// ---- the page ----
function renderHealth(container, ctx = {}) {
  const root = container.getRootNode();
  const page = el('div', 'health-page');
  const summary = el('div', 'health-summary');
  const toolbar = el('div', 'health-toolbar glass');
  const labelSel = el('select', 'health-filter');
  labelSel.setAttribute('aria-label', 'Filter by service');
  const statusSel = el('select', 'health-filter');
  statusSel.setAttribute('aria-label', 'Filter by status');
  for (const [v, t] of [['all', 'All statuses'], ['ok', 'OK'], ['warn', 'Warnings'], ['fail', 'Failed']]) statusSel.append(Object.assign(document.createElement('option'), { value: v, textContent: t }));
  const search = el('input', 'health-search');
  search.type = 'search'; search.placeholder = 'Search label, endpoint or DOM target…'; search.setAttribute('aria-label', 'Search the network log');
  for (const t of ['keydown', 'keyup', 'keypress']) search.addEventListener(t, e => e.stopPropagation());
  const filesBox = el('input');
  filesBox.type = 'checkbox';
  const filesLabel = el('label', 'row check');
  filesLabel.append(filesBox, el('span', '', 'Show file requests'));
  const prettyBox = el('input');
  prettyBox.type = 'checkbox';
  prettyBox.checked = healthUi.prettyJson;
  const prettyLabel = el('label', 'row check');
  prettyLabel.title = 'Show JSON replies as an editable file tree';
  prettyLabel.append(prettyBox, el('span', '', 'Pretty JSON'));
  const base64Box = el('input');
  base64Box.type = 'checkbox';
  base64Box.checked = healthUi.hideBase64;
  const base64Label = el('label', 'row check');
  base64Label.title = 'Show long base64 strings as <base64 string>. Turn off to see the saved start (up to 2 KB).';
  base64Label.append(base64Box, el('span', '', 'Shorten base64'));
  const runBtn = el('button', 'btn small primary', 'Run checks');
  const clearBtn = el('button', 'btn small', 'Clear log');
  const exportBtn = el('button', 'btn small', 'Export log');
  const runNote = el('span', 'status');
  toolbar.append(labelSel, statusSel, search, prettyLabel, base64Label, filesLabel, runBtn, clearBtn, exportBtn, runNote);
  const privacy = el('p', 'health-privacy muted', 'Entries clear automatically after 1 hour. This log lives only in this browser tab until you export it. Exported files can contain student names and other personal data, so check before sharing. Edit values in Pretty JSON before you copy or export.');
  const testerSection = el('section', 'health-tester glass');
  const testerHead = el('div', 'health-tester-head');
  testerHead.append(el('h3', 'health-tester-title', 'Endpoint tester'), el('span', 'health-tester-hint muted', 'Type an address and test it. Paths that start with / use this Compass site. Pick an example to fill the address, method and body.'));
  const testerForm = el('form', 'health-tester-form');
  const testerInput = el('input', 'health-tester-url');
  testerInput.type = 'text'; testerInput.inputMode = 'url'; testerInput.spellcheck = false; testerInput.autocomplete = 'off';
  testerInput.placeholder = 'https://www.google.com/generate_204 or /Services/…';
  testerInput.setAttribute('aria-label', 'Endpoint address');
  const testerPreset = el('select', 'health-filter health-tester-preset');
  testerPreset.setAttribute('aria-label', 'Examples');
  const googleGroup = document.createElement('optgroup');
  googleGroup.label = 'Google examples';
  for (const [value, label] of [
    ['', 'Choose an example…'],
    ['https://www.google.com/generate_204', 'Google connectivity check'],
    ['https://dns.google/resolve?name=example.com&type=A', 'Google DNS (JSON)'],
    ['https://www.google.com/', 'Google home page (HTML)'],
  ]) googleGroup.append(Object.assign(document.createElement('option'), { value, textContent: label }));
  const compassGroup = document.createElement('optgroup');
  compassGroup.label = 'Compass endpoints';
  for (const preset of HEALTH_COMPASS_PRESETS) compassGroup.append(Object.assign(document.createElement('option'), { value: `compass:${preset.id}`, textContent: `${preset.label} (${preset.method})` }));
  const onerosterGroup = document.createElement('optgroup');
  onerosterGroup.label = 'OneRoster endpoints';
  for (const preset of HEALTH_ONEROSTER_PRESETS) onerosterGroup.append(Object.assign(document.createElement('option'), { value: `oneroster:${preset.id}`, textContent: `${preset.label} (GET)` }));
  testerPreset.append(googleGroup, compassGroup, onerosterGroup);
  const testerMethod = el('select', 'health-filter health-tester-method');
  testerMethod.setAttribute('aria-label', 'Request method');
  for (const m of ['GET', 'POST']) testerMethod.append(Object.assign(document.createElement('option'), { value: m, textContent: m }));
  const testerRun = el('button', 'btn small primary health-tester-run', 'Test endpoint');
  testerRun.type = 'submit';
  const testerBodyWrap = el('label', 'health-tester-body-wrap');
  testerBodyWrap.append(el('span', 'health-tester-body-label', 'Request body (optional)'));
  const testerBody = el('textarea', 'health-tester-body-input');
  testerBody.rows = 2; testerBody.spellcheck = false; testerBody.maxLength = 100000;
  testerBody.placeholder = 'Optional JSON body, for example {"userId": 123}';
  testerBody.setAttribute('aria-label', 'Request body (optional)');
  testerBodyWrap.append(testerBody);
  testerBodyWrap.hidden = true;
  for (const node of [testerInput, testerBody]) for (const k of ['keydown', 'keyup', 'keypress']) node.addEventListener(k, e => e.stopPropagation());
  testerMethod.addEventListener('change', () => {
    testerBodyWrap.hidden = testerMethod.value !== 'POST';
    if (testerMethod.value === 'POST') testerBody.focus();
  });
  testerPreset.addEventListener('change', () => {
    const value = testerPreset.value;
    if (!value) return;
    if (value.startsWith('compass:') || value.startsWith('oneroster:')) {
      const sep = value.indexOf(':');
      const list = value.slice(0, sep) === 'oneroster' ? HEALTH_ONEROSTER_PRESETS : HEALTH_COMPASS_PRESETS;
      const preset = list.find(p => p.id === value.slice(sep + 1));
      if (!preset) return;
      const method = preset.method || 'GET';
      testerInput.value = preset.path;
      testerMethod.value = method;
      testerBodyWrap.hidden = method !== 'POST';
      testerBody.value = healthCompassBody(preset.body);
    } else {
      testerInput.value = value;
    }
    testerPreset.value = '';
    testerInput.focus();
  });
  testerForm.append(testerInput, testerMethod, testerPreset, testerRun);
  const testerResult = el('div', 'health-tester-result');
  testerResult.hidden = true;
  testerSection.append(testerHead, testerForm, testerBodyWrap, testerResult);
  const originalSection = el('section', 'health-original glass');
  const originalHead = el('div', 'health-original-head');
  const originalTitle = el('h3', 'health-original-title', 'Original Compass view');
  const originalCount = el('span', 'health-original-count muted');
  const originalActions = el('div', 'health-original-actions');
  const originalCopy = el('button', 'btn small', 'Copy endpoints');
  originalCopy.type = 'button';
  const originalClear = el('button', 'btn small', 'Clear');
  originalClear.type = 'button';
  originalActions.append(originalCopy, originalClear);
  originalHead.append(originalTitle, originalCount, originalActions);
  const originalNote = el('p', 'health-original-note muted', 'Requests seen while the original Compass view is open. Open an endpoint to see its last response; copy the paths to add new endpoints or labels to the health check.');
  const originalList = el('div', 'health-original-list');
  originalSection.append(originalHead, originalNote, originalList);
  const list = el('div', 'health-list');
  const empty = el('p', 'status health-empty', 'No requests logged yet. Open a few pages, or run the checks.');
  page.append(summary, toolbar, privacy, testerSection, originalSection, list, empty);
  container.append(page);

  const filterLabels = () => {
    const labels = new Set(Object.keys(HEALTH_LABELS));
    for (const e of healthLog.entries) labels.add(e.label);
    const cur = labelSel.value || 'all';
    labelSel.replaceChildren(Object.assign(document.createElement('option'), { value: 'all', textContent: 'All services' }),
      ...[...labels].sort((a, b) => a.localeCompare(b)).map(l => Object.assign(document.createElement('option'), { value: l, textContent: l })));
    labelSel.value = labels.has(cur) || cur === 'all' ? cur : 'all';
  };
  const visible = () => {
    const q = normKey(search.value.trim());
    const tokens = q.split(/\s+/).filter(Boolean);
    return healthLog.entries.filter(e => {
      if (!filesBox.checked && e.file) return false;
      if (labelSel.value !== 'all' && e.label !== labelSel.value) return false;
      const st = e.shape?.state || 'ok';
      if (statusSel.value === 'ok' && st !== 'ok') return false;
      if (statusSel.value === 'warn' && st !== 'warn') return false;
      if (statusSel.value === 'fail' && st !== 'fail' && e.ok) return false;
      if (!tokens.length) return true;
      const hay = normKey(`${e.label} ${e.endpoint} ${e.method} ${e.consumers || ''} ${(e.selectors || []).join(' ')} ${e.error || ''} ${stateText(e)}`);
      return tokens.every(t => hay.includes(t));
    });
  };
  function stateText(e) {
    if (!e.ok) return 'failed';
    const st = e.shape?.state;
    return st === 'warn' ? 'warning' : st === 'fail' ? 'failed' : 'ok';
  }
  function shapeNotes(e) {
    if (!e.shape || e.shape.state === 'pending') {
      const box = el('span', 'muted health-checking');
      const spin = el('span', 'loading-spinner');
      spin.setAttribute('aria-hidden', 'true');
      box.append(spin, el('span', '', 'Checking response shape…'));
      return box;
    }
    const box = el('div', 'health-notes');
    for (const n of e.shape.notes || []) {
      const cls = e.shape.state === 'fail' ? 'health-note health-note-fail' : e.shape.state === 'warn' ? 'health-note health-note-warn' : 'health-note health-note-ok';
      box.append(el('div', cls, n));
    }
    if (!box.childElementCount) box.append(el('div', 'health-note health-note-ok', 'No problems found'));
    return box;
  }
  function previewText(e) {
    const raw = healthEntryText(e);
    if (!raw) return 'No response body was captured for this request.';
    return raw.length > 20000 ? raw.slice(0, 20000) + '\n… (truncated)' : raw;
  }
  function buildDetail(e) {
    const detail = el('div', 'health-detail');
    const grid = el('div', 'health-detail-grid');
    const kv = (k, v, cls = '') => {
      const row = el('div', 'health-kv');
      row.append(el('span', 'health-k', k), el('span', 'health-v' + (cls ? ' ' + cls : ''), v));
      grid.append(row);
    };
    const meta = healthMeta(e.label);
    kv('Request', `${e.method} ${e.endpoint}`);
    kv('Status', e.status ? `HTTP ${e.status} · ${e.duration} ms` : e.ok ? `Answered · ${e.duration} ms` : `Failed · ${e.duration} ms`, e.ok ? '' : 'health-v-fail');
    if (e.request) kv('Sent', e.request);
    if (e.bytes != null) kv('Size', `${e.bytes} bytes`);
    if (e.error) kv('Error', e.error, 'health-v-fail');
    kv('DOM target', `${meta.consumers}${e.selectors?.length ? ` · ${e.selectors.join(' ')}` : ''}`);
    detail.append(grid);
    detail.append(el('h4', 'health-h', 'Shape check'), shapeNotes(e));
    const maps = healthMappedFields(e);
    const mapBox = el('div', 'health-map');
    mapBox.append(el('h4', 'health-h', 'JSON field → DOM parts'));
    if (maps.length) {
      const mapList = el('div', 'health-map-list');
      for (const m of maps) {
        const row = el('div', 'health-map-row');
        row.append(el('code', 'health-map-field', m.field), el('code', 'health-map-dom', m.dom), el('span', 'health-map-use', m.use));
        mapList.append(row);
      }
      mapBox.append(mapList);
    } else {
      mapBox.append(el('p', 'health-map-empty muted', `No field-level map yet for ${e.label}. This entry feeds ${meta.consumers}${meta.selectors?.length ? ` · ${meta.selectors.join(' ')}` : ''}.`));
    }
    detail.append(mapBox);
    const actions = el('div', 'health-actions');
    const copy = el('button', 'btn small', 'Copy JSON');
    copy.type = 'button';
    copy.onclick = () => copyButtonText(copy, healthEntryText(e, { redact: true }), 'Copy JSON');
    const showBtn = el('button', 'btn small', 'Show in page');
    showBtn.type = 'button';
    showBtn.disabled = !e.page && !e.selectors?.length;
    showBtn.onclick = () => {
      const pageId = e.page || meta.page;
      if (!pageId) return;
      ctx.show?.(pageId, true);
      const sels = (e.selectors?.length ? e.selectors : meta.selectors) || [];
      if (!sels.length) return;
      focusSearchHit(root, r => {
        for (const s of sels) {
          try { const node = r.querySelector(s); if (node) return node; } catch { /* bad selector */ }
        }
        // Wait until the health page is gone before falling back to the page body.
        if (r.querySelector('.health-page')) return null;
        return r.querySelector('.page-body > *') || r.querySelector('.page-body');
      });
    };
    actions.append(copy, showBtn);
    detail.append(actions);
    detail.append(el('h4', 'health-h', 'Response preview'));
    if (healthUi.prettyJson && e.json != null) {
      detail.append(el('p', 'health-pretty-hint muted', 'Edit any value to sanitise it. Copy JSON and Export log use your edits. Selectors show which DOM part reads each field.'));
      detail.append(buildJsonTree(e));
    } else {
      const pre = el('pre', 'health-json');
      pre.textContent = previewText(e);
      detail.append(pre);
    }
    return detail;
  }
  const refreshOpenDetails = (rows, skipFocused = false) => {
    const active = root.activeElement || document.activeElement;
    for (const row of rows || list.querySelectorAll('details.health-row[open]')) {
      if (skipFocused && active && row.contains(active) && active.matches?.('input, textarea')) continue;
      const entry = healthLog.entries.find(e => String(e.id) === row.dataset.id);
      const holder = row.querySelector('.health-detail-holder');
      if (entry && holder) holder.replaceChildren(buildDetail(entry));
    }
  };
  function drawList() {
    const entries = visible();
    const openIds = new Set([...list.querySelectorAll('details.health-row[open]')].map(d => Number(d.dataset.id)));
    list.replaceChildren();
    empty.hidden = entries.length > 0;
    for (const e of entries.slice(0, 120)) {
      const details = el('details', 'health-row');
      details.dataset.id = String(e.id);
      if (openIds.has(e.id)) details.open = true;
      const sum = el('summary', 'health-sum');
      const st = stateText(e);
      const pillClass = st === 'ok' ? 'health-pill health-pill-ok' : st === 'warn' ? 'health-pill health-pill-warn' : 'health-pill health-pill-fail';
      sum.append(
        el('span', 'health-time', hms(new Date(e.time))),
        (() => {
          const w = el('span', 'health-label');
          w.append(el('strong', '', e.label), el('span', 'health-dom', `${e.consumers || 'Compass data'}${e.selectors?.length ? ` · ${e.selectors.join(' ')}` : ''}`));
          return w;
        })(),
        el('span', 'health-endpoint', `${e.method} ${e.endpoint}`),
        el('span', pillClass, st),
        el('span', 'health-dur', `${e.duration} ms`),
      );
      details.append(sum);
      const holder = el('div', 'health-detail-holder');
      details.append(holder);
      details.addEventListener('toggle', () => {
        if (details.open) holder.replaceChildren(buildDetail(e));       // refresh shape info if it changed
      });
      if (details.open) holder.append(buildDetail(e));
      list.append(details);
    }
    if (entries.length > 120) list.append(el('p', 'status', `Showing the newest 120 of ${entries.length} matching requests.`));
  }
  function drawSummary() {
    const all = healthLog.entries;
    const okN = all.filter(e => e.ok && stateText(e) !== 'fail').length;
    const warnN = all.filter(e => e.ok && stateText(e) === 'warn').length;
    const failN = all.filter(e => !e.ok || stateText(e) === 'fail').length;
    const lastFail = all.find(e => !e.ok || stateText(e) === 'fail');
    const uid = (typeof cachedUserId !== 'undefined' && cachedUserId) || (typeof getUserId === 'function' ? getUserId() : null);
    const stat = (label, value, sub = '') => {
      const box = el('div', 'health-stat');
      box.append(el('span', 'health-stat-label', label), el('strong', 'health-stat-value', value));
      if (sub) box.append(el('span', 'health-stat-sub', sub));
      summary.append(box);
    };
    summary.replaceChildren();
    stat('Version', browser.runtime.getManifest().version);
    stat('User ID', uid ? 'Found' : 'Not found', uid ? `#${uid}` : 'Signed out?');
    stat('Requests logged', String(all.length), `${okN} ok · ${warnN} warning${warnN === 1 ? '' : 's'} · ${failN} failed`);
    stat('Last failure', lastFail ? hm(new Date(lastFail.time)) : 'None',
      lastFail ? `${lastFail.label} (${lastFail.status ? `HTTP ${lastFail.status}` : 'network error'})` : 'All requests worked');
  }
  function originalInitiatorName(v) {
    const s = String(v || '').toLowerCase();
    return s === 'xmlhttprequest' ? 'XHR' : s === 'fetch' ? 'fetch' : (s || 'request');
  }
  function originalEntryDetail(item) {
    const detail = el('div', 'health-detail health-original-detail');
    const grid = el('div', 'health-detail-grid');
    const kv = (k, v, cls = '') => {
      const row = el('div', 'health-kv');
      row.append(el('span', 'health-k', k), el('span', 'health-v' + (cls ? ' ' + cls : ''), v));
      grid.append(row);
    };
    kv('Request', `${item.method || 'GET'} ${item.endpoint}`);
    if (item.captured) kv('Response', item.status ? `HTTP ${item.status} · ${item.duration} ms` : `Failed · ${item.duration} ms`, item.ok ? '' : 'health-v-fail');
    else kv('Last seen', `${item.duration} ms`);
    if (item.request) kv('Sent', item.request);
    if (item.captured && item.bytes != null) kv('Size', `${item.bytes} bytes`);
    if (item.error) kv('Error', item.error, 'health-v-fail');
    detail.append(grid);
    if (!item.captured) {
      detail.append(el('p', 'health-map-empty muted', 'No response body was captured for this request. Responses are recorded while the original Compass view is open.'));
      return detail;
    }
    const actions = el('div', 'health-actions');
    const copy = el('button', 'btn small', 'Copy response');
    copy.type = 'button';
    copy.onclick = () => copyButtonText(copy, healthOriginalText(item, { redact: true }), 'Copy response');
    actions.append(copy);
    detail.append(actions);
    detail.append(el('h4', 'health-h', 'Response'));
    if (healthUi.prettyJson && item.json != null) {
      detail.append(el('p', 'health-pretty-hint muted', 'Edit any value to sanitise it. Copy response and Export log use your edits.'));
      detail.append(buildJsonTree(item));
    } else {
      const raw = healthOriginalText(item);
      const pre = el('pre', 'health-json');
      pre.textContent = raw.length > 20000 ? raw.slice(0, 20000) + '\n… (truncated)' : raw;
      detail.append(pre);
    }
    return detail;
  }
  function drawTester() {
    const t = healthUi.tester;
    testerResult.replaceChildren();
    testerResult.hidden = !t;
    testerRun.disabled = !!(t && t.pending);
    testerRun.textContent = t && t.pending ? 'Testing…' : 'Test endpoint';
    if (!t) return;
    const head = el('div', 'health-tester-result-head');
    if (t.pending) {
      testerResult.append(loadingIndicator('Testing…'), el('span', 'health-tester-url-shown', `${t.method || 'GET'} ${t.url}`));
      return;
    }
    const r = t.result || { ok: false, error: 'No response.' };
    let pill = 'No response', pillCls = 'health-pill-fail';
    if (r.ok && r.opaque) { pill = 'Answered, hidden'; pillCls = 'health-pill-warn'; }
    else if (r.ok) { pill = `HTTP ${r.status}${r.statusText ? ' ' + r.statusText : ''}`; pillCls = r.status >= 400 ? 'health-pill-warn' : 'health-pill-ok'; }
    head.append(el('span', pillCls, pill), el('span', 'health-tester-url-shown', `${r.method || 'GET'} ${r.url || t.url}`), el('span', 'health-dur', `${Math.round(r.duration || 0)} ms`));
    if (r.contentType) head.append(el('span', 'health-tester-type muted', String(r.contentType).split(';')[0]));
    testerResult.append(head);
    let note = '';
    if (!r.ok) note = r.error || 'No response.';
    else if (r.opaque) note = 'The site answered, but scripts cannot read its reply (CORS). The status and body are hidden.';
    else if (r.skipped) note = r.skipped;
    if (note) testerResult.append(el('p', 'health-tester-note' + (!r.ok ? ' health-v-fail' : ' muted'), note));
    if (r.ok && !r.opaque && r.body) {
      const entry = healthLog.entries.find(e => e.id === t.entryId);
      if (entry && healthUi.prettyJson && entry.json != null) {
        testerResult.append(el('p', 'health-pretty-hint muted', 'Edit any value to sanitise it. Export log uses your edits.'), buildJsonTree(entry));
        return;
      }
      let body = entry && entry.json != null ? healthEntryText(entry) : r.body;
      if (!entry || entry.json == null) {
        try { if (/json/i.test(r.contentType || '') || /^\s*[[{]/.test(body)) body = JSON.stringify(JSON.parse(body), null, 2); } catch { /* plain text */ }
      }
      const pre = el('pre', 'health-json health-tester-body');
      pre.textContent = body.length > 20000 ? body.slice(0, 20000) + '\n… (truncated)' : body;
      testerResult.append(pre);
    } else if (r.ok && !r.opaque && !r.skipped) {
      testerResult.append(el('p', 'health-tester-note muted', 'The response had no body.'));
    }
  }
  async function runEndpointTest() {
    const raw = testerInput.value.trim();
    const method = testerMethod.value === 'POST' ? 'POST' : 'GET';
    const sentBody = method === 'POST' ? testerBody.value : '';
    if (!raw) {
      healthUi.tester = { url: '', method, result: { ok: false, error: 'Type an endpoint address first.' } };
      drawTester();
      testerInput.focus();
      return;
    }
    healthUi.tester = { url: raw, method, pending: true };
    drawTester();
    let res;
    try { res = await browser.runtime.sendMessage({ type: 'testEndpoint', url: raw, method, body: sentBody }); }
    catch { res = { ok: false, error: 'The background helper did not answer. Reload the page and try again.' }; }
    if (!res || typeof res !== 'object') res = { ok: false, error: 'The background helper did not answer.' };
    const result = { ...res, url: res.url || raw, method: res.method || method };
    const duration = Math.round(Number(result.duration) || 0);
    const status = Number(result.status) || 0;
    const httpOk = !!result.ok && (!!result.opaque || (status >= 200 && status < 400));
    const replyBody = result.ok && !result.opaque && typeof result.body === 'string' ? result.body : '';
    let json = null;
    if (replyBody) { try { json = healthLimitJson(JSON.parse(replyBody)); } catch { /* not JSON */ } }
    let shape;
    if (!result.ok) shape = { state: 'fail', notes: [result.error || 'No response'] };
    else if (result.opaque) shape = { state: 'warn', notes: ['The site answered, but scripts cannot read its reply (CORS).'] };
    else if (status >= 400) shape = { state: 'fail', notes: [`HTTP ${status}${result.statusText ? ' ' + result.statusText : ''}`] };
    else shape = { state: 'ok', notes: [`HTTP ${status}${result.statusText ? ' ' + result.statusText : ''}${result.contentType ? ` · ${String(result.contentType).split(';')[0]}` : ''}`] };
    const meta = healthMeta('Endpoint tester');
    const sentNote = healthRequestText(sentBody);
    const entry = {
      id: ++healthLog.seq, time: Date.now(), label: 'Endpoint tester', endpoint: healthEndpoint(result.url), method: result.method,
      status, ok: httpOk, duration, request: sentNote, json, text: replyBody, bytes: Number(result.bytes) || (replyBody ? replyBody.length : null),
      error: result.ok ? '' : (result.error || ''), file: false, shape,
      consumers: meta.consumers, selectors: [], page: '',
    };
    healthUi.tester = { url: raw, method, result, entryId: entry.id };
    healthPush(entry);
    drawTester();
  }
  function drawOriginal() {
    const entries = healthOriginal.entries;
    originalCount.textContent = `${entries.length} endpoint${entries.length === 1 ? '' : 's'}`;
    originalCopy.disabled = !entries.length;
    originalClear.disabled = !entries.length;
    originalList.replaceChildren();
    if (!entries.length) {
      originalList.append(el('p', 'status health-original-empty',
        healthOriginal.active ? 'Recording… use the original Compass pages now.'
          : 'No original Compass requests yet. Use “Show original Compass”, move around Compass, then come back here.'));
      return;
    }
    for (const item of entries.slice(0, 60)) {
      const details = el('details', 'health-original-row');
      details.dataset.path = item.path;
      const open = healthUi.originalOpen.has(item.path);
      details.open = open;
      const sum = el('summary', 'health-original-sum');
      const main = el('div', 'health-original-main');
      main.append(el('strong', 'health-original-path', item.endpoint));
      const statusPart = item.captured ? ` · HTTP ${item.status || '—'} · last ${item.duration} ms` : ` · last ${item.duration} ms`;
      main.append(el('span', 'health-original-meta',
        `${item.count} hit${item.count === 1 ? '' : 's'} · ${originalInitiatorName(item.initiator)}${statusPart}`));
      const known = HEALTH_PATH_LABELS[item.path];
      if (!known) main.append(el('span', 'health-original-suggest', `Suggested label: ${healthLabelFor(item.path)}`));
      sum.append(main, el('span', known ? 'health-pill health-pill-ok' : 'health-pill health-pill-warn', known || 'New endpoint'));
      const holder = el('div', 'health-original-holder');
      details.append(sum, holder);
      const fill = () => {
        if (details.open) holder.replaceChildren(originalEntryDetail(item));
        else holder.replaceChildren();
      };
      details.addEventListener('toggle', () => {
        if (!details.isConnected) return;
        if (details.open) healthUi.originalOpen.add(item.path); else healthUi.originalOpen.delete(item.path);
        fill();
      });
      if (open) fill();
      originalList.append(details);
    }
    if (entries.length > 60) originalList.append(el('p', 'status', `Showing the newest 60 of ${entries.length} endpoints.`));
  }
  const refreshOpenOriginal = () => {
    for (const row of originalList.querySelectorAll('details.health-original-row[open]')) {
      const item = healthOriginal.entries.find(e => e.path === row.dataset.path);
      const holder = row.querySelector('.health-original-holder');
      if (item && holder) holder.replaceChildren(originalEntryDetail(item));
    }
  };
  const paint = () => { healthPrune(Date.now(), true); filterLabels(); drawSummary(); drawOriginal(); drawList(); };
  labelSel.addEventListener('change', drawList);
  statusSel.addEventListener('change', drawList);
  search.addEventListener('input', drawList);
  filesBox.addEventListener('change', drawList);
  prettyBox.onchange = () => { healthUi.prettyJson = prettyBox.checked; refreshOpenDetails(); refreshOpenOriginal(); drawTester(); };
  base64Box.onchange = () => { healthUi.hideBase64 = base64Box.checked; refreshOpenDetails(); refreshOpenOriginal(); };
  originalCopy.onclick = () => copyButtonText(originalCopy, [...new Set(healthOriginal.entries.map(e => e.path))].join('\n'), 'Copy endpoints');
  originalClear.onclick = () => {
    healthOriginal.entries.length = 0;
    healthUi.originalOpen.clear();
    healthNotify();
  };
  clearBtn.onclick = () => {
    healthLog.entries.length = 0;
    healthNotify();
  };
  exportBtn.onclick = () => {
    downloadJson(`complus-health-log-${new Date().toLocaleDateString('sv')}.json`, healthExport());
  };
  runBtn.onclick = async () => {
    runBtn.disabled = true; runBtn.textContent = 'Checking…'; runNote.textContent = '';
    const checks = [];
    const push = fn => { try { checks.push(Promise.resolve(fn()).catch(() => {})); } catch { /* ignore */ } };
    push(async () => { const id = await resolveUserId(); if (!id) throw new Error('No user ID'); const d = startOfDay(new Date()); await fetchEvents(id, d, addDays(d, 0)); });
    push(() => fetchFeed({ count: 1 }));
    push(() => fetchChronicle({ pageSize: 1 }));
    push(() => { invalidateTasks(); return fetchTasks({ page: 1, limit: 1 }); });
    push(() => getActionCentre('GetEvents'));
    push(() => getActionCentre('GetPastEvents'));
    push(() => getActionCentre('GetUpcomingClubs'));
    push(() => fetchStaff());
    push(() => fetchLocations());
    push(() => fetchTerms());
    push(() => getAcademicGroups());
    push(() => getMyReports());
    push(async () => {
      const res = checkAuth(await netFetch('School docs', '/Services/Wiki.svc/GetSchoolDocumentationNode?sessionstate=readonly', {
        method: 'POST', credentials: 'same-origin',
        headers: { Accept: 'application/json, text/javascript, */*; q=0.01', 'Content-Type': 'application/json; charset=utf-8', 'X-Requested-With': 'XMLHttpRequest' },
        body: '{}',
      }));
      if (res.ok) await res.json().catch(() => null);
    });
    await Promise.allSettled(checks);
    runBtn.disabled = false; runBtn.textContent = 'Run checks';
    runNote.textContent = `Ran ${checks.length} checks.`;
    paint();
  };
  testerForm.addEventListener('submit', e => { e.preventDefault(); runEndpointTest(); });
  const onLog = () => {
    // Keep expanded rows open and refresh them. Skip the row being edited so typing keeps focus.
    drawTester();
    drawOriginal();
    const openRows = [...list.querySelectorAll('details.health-row[open]')]
      .filter(d => healthLog.entries.some(e => String(e.id) === d.dataset.id));
    if (!openRows.length) { paint(); return; }
    filterLabels(); drawSummary();
    refreshOpenDetails(openRows, true);
  };
  healthLog.listeners.add(onLog);
  drawTester();
  paint();
  return () => { healthLog.listeners.delete(onLog); };
}

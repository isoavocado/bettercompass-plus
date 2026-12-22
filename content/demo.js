// ---- Demo mode (item 12) ----
// When Settings > Advanced > Demo mode is on, every Compass service call answers with
// placeholder data instead of hitting the real school. Keeps debugging / screenshots
// privacy-safe. Shapes mirror tools/mock_compass.py plus lorem ipsum fallback text.
const LOREM = "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco.";
const lorem = (n = 3) => Array.from({ length: n }, () => LOREM).join(' ');

const today = new Date();
today.setHours(0, 0, 0, 0);
// dayKey / addDays come from api.js (shared global scope); iso is demo-local.
const iso = (d, h) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h).toISOString();

const demoEvents = () => {
  const out = [];
  const subs = [['Mathematics', 'MAT8A', '#dbeafe', '#1e3a8a'], ['English', 'ENG8B', '#dcfce7', '#14532d'],
    ['Science', 'SCI8C', '#fef3c7', '#78350f'], ['History', 'HIS8D', '#fae8ff', '#701a75'], ['PE', 'PE8E', '#ffedd5', '#7c2d12']];
  for (let offset = -3; offset <= 14; offset++) {
    const day = addDays(today, offset);
    if (day.getDay() === 0 || day.getDay() === 6) continue;
    for (let p = 1; p <= 5; p++) {
      const [name, code, bg, fg] = subs[(day.getDay() + p) % subs.length];
      out.push({
        id: `demo-${dayKey(day)}-${p}`, activityId: 1000 + p, activityTypeName: 'StandardClass',
        subjectLongName: name, title: code, period: p, allDay: false,
        start: iso(day, 8 + p - 1), finish: iso(day, 9 + p - 1), runningStatus: null,
        backgroundColor: bg, textColor: fg,
        locations: [{ locationId: 40 + p, locationName: `Room ${40 + p}` }],
        managers: [{ managerImportIdentifier: 'SMI001', managerUserId: 900 + p }],
        going: 22 + (p * 3 % 7),
        lp: p <= 3 ? { name: `LP: ${dayKey(day)} - ${8 + p - 1}:00`, wnid: 4242, fileAssetId: 'asset-plan' } : null,
      });
    }
    out.push({ id: `demo-note-${dayKey(day)}`, activityId: 5000, activityTypeName: 'Notice', subjectLongName: 'Notice', title: 'School assembly', allDay: true, start: iso(day, 0), finish: iso(day, 0), runningStatus: null, locations: [], managers: [] });
  }
  return out;
};

// The field names Compass sends: itemContent, createdTimestamp, createdUserName.
// With the wrong ones the post body is empty and the date and author are missing.
const demoFeed = () => [
  { feedItemId: 5001, title: 'Swimming carnival results', itemContent: `<p>${lorem(3)}</p>`, createdTimestamp: today.toISOString(), createdUserName: 'Mrs Patel', isRead: false, isSaved: false, tags: [{ name: 'Sport' }], userIdCreator: 901, createdUserImportIdentifier: 'SMI001', viewCount: 1448, attachments: [{ attachmentId: 37690, name: 'Newsletter 18 - End of 2026.pdf', path: '/Services/FileDownload/FileRequestHandler?FileDownloadType=1&file=6056&schoolId=', type: 2 }] },
  { feedItemId: 5002, title: 'Library books due Friday', itemContent: `<p>${lorem(1)}</p>`, createdTimestamp: addDays(today, -2).toISOString(), createdUserName: 'Library', isRead: true, isSaved: false, tags: [], userIdCreator: 902, createdUserImportIdentifier: 'SMI002' },
];

const demoTasks = () => {
  const subs = [['Mathematics', '8A Mathematics'], ['History', '8D History'], ['Art', '8B Art'], ['Science', '8C Science'], ['English', '8E English']];
  const out = [];
  for (let n = 0; n < 24; n++) {
    const [name, group] = subs[n % subs.length];
    const due = addDays(today, (n % 14) - 5);
    const graded = n % 3 ? 40 + (n * 7) % 60 : null;
    out.push({
      id: 700 + n, name: `Task ${n + 1}: work for ${group}`, groupName: group, subjectName: name,
      description: `<p>${lorem(1)}</p>`, dueDateTimestamp: new Date(due.getFullYear(), due.getMonth(), due.getDate(), 9).toISOString(),
      hidden: false, important: false,
      students: [{ id: 1, userId: 1, submissionStatus: n % 4 ? 'Submitted' : 'Pending', submissions: n % 4 ? [{ id: (700 + n) * 10, fileName: 'work.pdf', timestamp: addDays(today, -1).toISOString() }] : [] }],
      gradingItems: [{ id: 1, name: 'Mark', max: 100, ordinal: 1, isPrimaryGrade: true }],
      submissionItems: [{ id: 1, name: 'Your work' }],
      securityOptions: [{ userBaseRole: 1, allowSubmission: true }],
      results: graded != null ? [{ id: (700 + n) * 100 + 1, taskGradingItemId: 1, result: graded, ordinal: 1 }] : [],
    });
  }
  return out;
};

const demoStaff = () => Array.from({ length: 12 }, (_, n) => ({
  id: 900 + n, importIdentifier: `SMI${String(n + 1).padStart(3, '0')}`,
  firstName: `Teacher${n}`, lastName: `Surname${n}`, displayName: `Teacher${n} Surname${n}`, email: `t${n}@school.test`,
  pv: `mockphoto_${n}?requestguid=mock-guid-${n}&verify=9999999999-mocksignature`,
  userHouse: ['Red', 'Blue', 'Green', 'Yellow'][n % 4], userHouseColour: ['#e5484d', '#2951a5', '#2e9e5b', '#d9a400'][n % 4],
}));

const demoLocations = () => Array.from({ length: 9 }, (_, n) => ({ locationId: 40 + n, locationName: `Room ${40 + n}`, buildingName: 'Main' }));

const demoTerms = () => {
  const y = today.getFullYear();
  return [{ id: 1, cy: String(y), n: 'Term 1', s: `28/01/${y}`, f: `03/04/${y}` },
    { id: 2, cy: String(y), n: 'Term 2', s: `20/04/${y}`, f: `03/07/${y}` },
    { id: 3, cy: String(y), n: 'Term 3', s: `13/07/${y}`, f: `18/09/${y}` },
    { id: 4, cy: String(y), n: 'Term 4', s: `05/10/${y}`, f: `18/12/${y}` }];
};

const demoChronicle = () => {
  const now = new Date();
  const out = [];
  for (let n = 0; n < 4; n++) {
    const id = 700000 + n;
    const when = new Date(now.getTime() - n * 864e5);
    out.push({ parentEntryId: id, chronicleEntries: [{ id, entryId: id, name: ['Commendation', 'Detention', 'Merit', 'Commendation'][n], categoryName: ['Commendation', 'Detention', 'Merit', 'Commendation'][n], categoryId: 26, templateName: 'Entry', rating: n % 3 + 1, points: n % 3 - 1, createdTimestamp: when.toISOString(), occurredTimestamp: when.toISOString(), userNameCreated: 'teacher name', userIdCreator: 7804, inputFields: [{ id: 1, name: 'Overview', value: lorem(1), isPrimaryField: true }, { id: 2, name: 'Details', value: '' }], attachments: [], feedComments: [] }] });
  }
  return { total: out.length, data: out };
};

const demoActionCentre = () => [
  { id: 9001, name: 'Swimming carnival', start: iso(today, 9), finish: iso(addDays(today, 0), 12), place: 'Sports centre', description: `<p>${lorem(1)}</p>`, about: `<p>${lorem(1)}</p>`, bring: 'Swimmers cap, towel', dressCode: 'School sports uniform', sessions: [{ id: 1, name: 'Heats', start: today.toISOString() }], requiresConsent: false, requiresPayment: false, cost: 0, paid: 0, optIn: false, canConsent: false, going: 84 },
  { id: 9002, name: 'Debate club', start: iso(addDays(today, 3), 15), finish: iso(addDays(today, 3), 16), place: 'Library', description: `<p>${lorem(1)}</p>`, about: `<p>${lorem(1)}</p>`, sessions: [], requiresConsent: true, canConsent: true, requiresPayment: false, cost: 0, paid: 0, going: 16 },
];

const demoResources = () => ({
  id: 1, name: 'Class resources', type: 0,
  children: [
    { id: 11, name: 'Term 4', type: 1,
      children: [{ id: 111, name: 'Worksheet 7.pdf', type: 4, content: { fileAssetId: 'asset-111', filename: 'Worksheet 7.pdf' }, createdByUsername: 'Mrs Patel', createdTimestamp: addDays(today, -2).toISOString() }],
    },
    { id: 12, name: 'Reading list.docx', type: 4, content: { fileAssetId: 'asset-12', filename: 'Reading list.docx' }, createdByUsername: 'Mr Nguyen', createdTimestamp: addDays(today, -9).toISOString() },
    { id: 13, name: 'Excursion consent', type: 5, content: { url: 'https://example.com/consent' }, createdByUsername: 'Mrs Patel', createdTimestamp: addDays(today, -2).toISOString() },
  ],
});

const demoDocs = () => DOC_DEMO;
const demoBanner = () => ({ d: 'assetPath/Pix/ActivityHeader/Art.svg' });
const demoClassNews = () => [
  { feedItemId: 9001, title: 'Demo class news', itemContent: '<p>This is demo class news.</p>', createdTimestamp: today.toISOString(), start: today.toISOString(), viewCount: 3, userIdCreator: 901, overrideCreatorName: 'Demo Teacher', tags: [], isRead: false, isSaved: false, canComment: false, canReact: false, commentCount: 0, comments: [], reactionCount: [], attachments: [], poll: null, chronicleEntryId: null, feedItemIdParent: null, feedItems: null, sourceSchoolId: null },
];
const demoUserDetails = () => ({ userId: 1, userFirstName: 'Demo', userLastName: 'Student', userPreferredName: 'Demo', userDisplayCode: '100001', userYearLevel: 'Year 9', userYearLevelId: 9, userFormGroup: '9A', userCampus: 'Main campus', userHouse: 'Blue', userHouseColour: '#2951a5', userPhotoPath: '' });
const demoApprovals = () => ({ total: 0, data: [] });
const demoReports = () => [];

// ---- attendance (shapes mirror attendance.js's normalisers) ----
const demoPeriods = () => {
  const out = [];
  for (let p = 1; p <= 6; p++) {
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 8 + p - 1);
    const finish = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 9 + p - 1);
    const late = p === 3, absent = p === 5;
    const ext = absent
      ? { periodCalc_Present: false, periodCalc_NotPresentUnapproved: true, periodCalc_LateUnapproved: false, periodCalc_LateParentApproved: false, periodCalc_NotMarked: false, n: 'Absent', d: 'Absent (unapproved)', shortCode: 'A' }
      : late
        ? { periodCalc_Present: false, periodCalc_NotPresentUnapproved: false, periodCalc_LateUnapproved: false, periodCalc_LateParentApproved: true, periodCalc_NotMarked: false, n: 'Late', d: 'Late (parent approved)', shortCode: 'L' }
        : { periodCalc_Present: true, periodCalc_NotPresentUnapproved: false, periodCalc_LateUnapproved: false, periodCalc_LateParentApproved: false, periodCalc_NotMarked: false, n: 'Present', d: 'Present at school', shortCode: 'P' };
    out.push({
      periodId: p, name: `Period ${p}`, importIdentifier: `P${p}`,
      start: start.toISOString(), finish: finish.toISOString(),
      status: absent ? 4 : late ? 3 : 1, statusName: ext.n, extendedStatus: ext,
      teachingTime: true, onCampus: true,
    });
  }
  return out;
};

const demoDayOverview = () => [{
  start: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 8).toISOString(),
  finish: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 15).toISOString(),
  status: 1, statusName: 'Present at school', onCampus: true,
}];

const demoTermDays = () => {
  const y = today.getFullYear();
  return [
    { termName: 'Term 1', attendanceRatePercent: 97, wholePresent: 38, wholeCounted: 1, wholeNotCounted: 0, partialPresent: 7, partialCounted: 0, partialNotCounted: 0, fullDayAbsence: 1, halfDayAbsence: 0 },
    { termName: 'Term 2', attendanceRatePercent: 95, wholePresent: 41, wholeCounted: 2, wholeNotCounted: 0, partialPresent: 6, partialCounted: 1, partialNotCounted: 0, fullDayAbsence: 2, halfDayAbsence: 1 },
    { termName: 'Term 3', attendanceRatePercent: 96, wholePresent: 30, wholeCounted: 1, wholeNotCounted: 1, partialPresent: 5, partialCounted: 0, partialNotCounted: 0, fullDayAbsence: 1, halfDayAbsence: 1 },
  ];
};

const demoHalfDays = () => {
  const out = [];
  const y = today.getFullYear();
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const recent = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 3);
  while (recent.getDay() === 0 || recent.getDay() === 6) recent.setDate(recent.getDate() - 1);
  for (let d = new Date(y, 0, 1); d <= end; d.setDate(d.getDate() + 1)) {
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    const key = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const half = d.getDate() % 11 === 0 || key === dayKey(recent);
    out.push({
      dateEqualityProperty: key, date: d.toISOString(),
      amStatus: 1, amStatusName: 'Present', amStatusDesc: 'Present at school',
      pmStatus: half ? 4 : 1, pmStatusName: half ? 'Absent' : 'Present', pmStatusDesc: half ? 'Absent (unapproved)' : 'Present at school',
      countedAbsence: half, wholeDayAbsence: false, partialAbsence: half,
    });
  }
  return out;
};

const demoAttendanceSummary = () => [
  { an: 'Mathematics', fg: '8A', ta: 24, p: 23, pa: '96', authorizedabsence: 0, unauthorizedabsence: 1, l: 0 },
  { an: 'English', fg: '8B', ta: 22, p: 22, pa: '100', authorizedabsence: 0, unauthorizedabsence: 0, l: 0 },
  { an: 'Science', fg: '8C', ta: 23, p: 21, pa: '91', authorizedabsence: 1, unauthorizedabsence: 1, l: 1 },
  { an: 'History', fg: '8D', ta: 20, p: 20, pa: '100', authorizedabsence: 0, unauthorizedabsence: 0, l: 0 },
  { an: 'Physical Education', fg: '8E', ta: 18, p: 17, pa: '94', authorizedabsence: 1, unauthorizedabsence: 0, l: 0 },
];

// ---- analytics (shape mirrors reports.js normaliseGraphs) ----
const demoGraphs = () => {
  const build = (title, points) => ({
    Value: [{
      type: 'radar', title,
      graphData: points.map(([name, value]) => [{ key: 'measureName', value: name }, { key: 'value', value }]),
      graphSeries: [{ yField: ['value'] }],
      graphAxes: [{ maximum: 100, minimum: 0 }],
    }],
  });
  return [
    build('NAPLAN progression', [['Reading', 72], ['Writing', 68], ['Spelling', 81], ['Grammar', 75], ['Numeracy', 70]]),
    build('Achievement by strand', [['Understanding', 66], ['Applying', 71], ['Analysing', 63], ['Evaluating', 69], ['Creating', 74]]),
  ];
};

// ---- lesson detail (shape mirrors lesson.js normaliseLessonRaw) ----
const demoLesson = () => ({
  id: `demo-lesson-${dayKey(today)}`, ActivityImportIdentifier: 'MAT8A', ActivityDisplayName: 'MAT8A',
  SubjectName: 'Mathematics', ActivitySingular: 'Class', name: 'Mathematics',
  st: iso(today, 9), fn: iso(today, 10), RunningStatus: true,
  CurrentInstance: false, PastInstance: true, FutureInstance: false, UpcomingInstance: false,
  AttendeeCount: 24,
  managers: [{ ManagerUserId: 900, ManagerImportIdentifier: 'SMI001', ManagerName: 'Teacher1 Surname1', ManagerTextReadable: 'Teacher1 Surname1', ManagerPhotoPath: '' }],
  LocationDetails: { longName: 'Room 41', building: 'Main', seatNumber: 28, computerNumber: 1, hasSmartboard: true, hasWhiteboard: true, hasProjector: false },
  lp: { name: `LP: ${dayKey(today)} - 09:00`, wnid: 4242, fileAssetId: 'asset-plan' },
});

const demoClassInstances = () => {
  const out = [];
  for (let n = 0; n < 5; n++) {
    const day = addDays(today, n);
    out.push({
      id: `demo-instance-${n}`, st: iso(day, 9), fn: iso(day, 10), RunningStatus: true,
      LocationDetails: { longName: 'Room 41', building: 'Main' },
      locations: [{ LocationDetails: { longName: 'Room 41', building: 'Main' } }],
      managers: [{ ManagerUserId: 900, ManagerImportIdentifier: 'SMI001', ManagerName: 'Teacher1 Surname1', ManagerTextReadable: 'Teacher1 Surname1', CoveringName: '' }],
    });
  }
  return out;
};

const PATH_ANSWERS = {
  '/Services/Calendar.svc/GetCalendarEventsByUser': () => ({ d: demoEvents() }),
  '/Services/Feed.svc/GetFeedItems': () => ({ d: demoFeed() }),
  '/Services/User.svc/GetAllStaffWithoutActiveAt': () => ({ d: demoStaff() }),
  '/Services/ReferenceDataCache.svc/GetAllLocations': () => ({ d: demoLocations() }),
  '/Services/ReferenceDataCache.svc/GetAllTerms': () => ({ d: demoTerms() }),
  '/Services/LearningTasks.svc/GetAllLearningTasksByUserId': () => { const every = demoTasks(); return { d: every }; },
  '/Services/ChronicleV2.svc/GetUserChronicleFeedThin': () => ({ d: demoChronicle() }),
  '/Services/Wiki.svc/GetActivityAndSubjectResourcesNode': () => ({ d: demoResources() }),
  '/Services/Wiki.svc/GetSchoolDocumentationNode': () => ({ d: demoDocs() }),
  '/Services/ActionCentre.svc/GetActionCentre': () => ({ d: demoActionCentre() }),
  '/Services/User.svc/GetUserDetailsBlobByUserId': () => ({ d: demoUserDetails() }),
  '/Services/Attendance.svc/GetSchoolApprovals': () => ({ d: demoApprovals() }),
  '/Services/Reports.svc/GetMyReportsList': () => ({ d: demoReports() }),
  // attendance
  '/Services/AttendanceV2.svc/GetPeriodsForTimeline': () => ({ d: demoPeriods() }),
  '/Services/AttendanceV2.svc/GetDayOverviewForTimeline': () => ({ d: demoDayOverview() }),
  '/Services/AttendanceV2.svc/GetHalfDaySummaryGridLines': () => ({ d: demoHalfDays() }),
  '/Services/ReferenceData.svc/GetTermAttendanceDays': () => ({ d: demoTermDays() }),
  '/Services/Attendance.svc/GetAttendanceSummary': () => ({ d: demoAttendanceSummary() }),
  // analytics + lessons
  '/Services/AnalyticsV2.svc/GetLatestGraphsByUserIds': () => ({ d: demoGraphs() }),
  '/Services/Activity.svc/GetHeaderImageUrlByActivityId': () => ({ d: demoBanner() }),
  '/Services/Activity.svc/GetLessonsByInstanceIdQuick': () => ({ d: demoLesson() }),
  '/Services/Activity.svc/GetLessonsByInstanceId': () => ({ d: { Instances: demoClassInstances() } }),
  '/Services/Feed.svc/GetFeedItemsByActivityId': () => ({ d: demoClassNews() }),
  // feed write actions: nothing to return, the callers only need it not to fail
  '/Services/Feed.svc/SetRead': () => ({ d: {} }),
  '/Services/Feed.svc/SaveToUser': () => ({ d: {} }),
  '/Services/Feed.svc/ReactToItem': () => ({ d: {} }),
};

// A lesson plan is an HTML document, not a service answer, so it gets its own mock.
const demoPlanHtml = () => `<div><h2>Lesson plan</h2><p>Today: fractions, then the worksheet on page 41.</p>
<ul><li>Warm-up: 5 questions</li><li>Work through the sheet</li></ul></div>`;

let demoPatched = false;
let demoOrigFetch = null;

// Patch window.fetch so every Compass service call answers with placeholder data.
// Idempotent: calling it again while already patched is a no-op.
// Only Compass service paths (/Services/...) are intercepted; everything else passes through
// to the real fetch so the page's own initialization is never affected by demo data.
function enableDemoMode() {
  if (demoPatched) return;
  demoOrigFetch = window.fetch.bind(window);
  demoPatched = true;
  window.fetch = async (input, init) => {
    // If demo mode has been turned off, stop intercepting and remove the patch
    try {
      if (!settings?.advanced?.demo) {
        const original = demoOrigFetch;
        disableDemoMode();
        return original(input, init);
      }
    } catch {
      // settings not ready yet: fall through to real fetch
      return demoOrigFetch(input, init);
    }
    try {
      // Compass service calls use relative paths ("/Services/..."), so resolve against the page
      // origin first and match on the pathname. Absolute URLs to other sites are left alone.
      const raw = input instanceof Request ? input.url : String(input);
      const url = new URL(raw, location.origin);
      if (url.origin !== location.origin) return demoOrigFetch(input, init);
      const path = url.pathname;
      // a lesson plan is downloaded as a document, not as a service answer
      if (path.startsWith('/Services/FileAssets.svc/DownloadFile')) {
        if (init && init.signal && init.signal.aborted) throw new Error('AbortError');
        return new Response(demoPlanHtml(), { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      // news feed attachments download as a small placeholder PDF
      if (path.startsWith('/Services/FileDownload/FileRequestHandler')) {
        if (init && init.signal && init.signal.aborted) throw new Error('AbortError');
        return new Response(new Blob(['%PDF-1.4\n% demo news attachment\n'], { type: 'application/pdf' }), {
          status: 200, headers: { 'Content-Type': 'application/pdf' },
        });
      }
      const answer = PATH_ANSWERS[path] || (path.startsWith('/Services/ActionCentre.svc/') ? PATH_ANSWERS['/Services/ActionCentre.svc/GetActionCentre'] : null);
      if (!answer) return demoOrigFetch(input, init);
      if (init && init.signal && init.signal.aborted) throw new Error('AbortError');
      const payload = answer();
      return new Response(JSON.stringify({ d: payload.d ?? payload }), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    } catch (err) {
      // Any problem with the mock falls through to the real fetch so demo mode can never break Compass
      return demoOrigFetch(input, init);
    }
  };
}

// Remove the fetch patch and restore real network requests.
function disableDemoMode() {
  if (!demoPatched) return;
  window.fetch = demoOrigFetch;
  demoOrigFetch = null;
  demoPatched = false;
}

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

const demoFeed = () => [
  { id: 'feed-1', title: 'Swimming carnival results', body: `<p>${lorem(1)}</p>`, published: today.toISOString(), author: { displayName: 'Mrs Patel' }, isRead: false, isSaved: false, tags: [{ name: 'Sport' }], userIdCreator: 901, createdUserImportIdentifier: 'SMI001' },
  { id: 'feed-2', title: 'Library books due Friday', body: `<p>${lorem(1)}</p>`, published: addDays(today, -2).toISOString(), author: { displayName: 'Library' }, isRead: true, isSaved: false, tags: [], userIdCreator: 902, createdUserImportIdentifier: 'SMI002' },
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
      results: graded != null ? [{ id: graded, taskGradingItemId: 1, result: graded, ordinal: 1 }] : [],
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
  return [{ termId: 1, name: 'Term 1', startDate: `${y}-01-01`, endDate: `${y}-04-01` },
    { termId: 2, name: 'Term 2', startDate: `${y}-04-02`, endDate: `${y}-07-01` },
    { termId: 3, name: 'Term 3', startDate: `${y}-07-02`, endDate: `${y}-12-20` }];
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
const demoUserDetails = () => ({ userId: 1, userFirstName: 'Demo', userLastName: 'Student', userPreferredName: 'Demo', userDisplayCode: '139995', userYearLevel: 'Year 9', userYearLevelId: 9, userFormGroup: '9A', userCampus: 'Main campus', userHouse: 'Blue', userHouseColour: '#2951a5', userPhotoPath: '' });
const demoApprovals = () => ({ total: 0, data: [] });
const demoReports = () => [];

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
};

let demoPatched = false;
function enableDemoMode() {
  if (demoPatched) return;
  demoPatched = true;
  const origFetch = window.fetch;
  window.fetch = async (input, init) => {
    // If demo mode has been turned off, stop intercepting and remove the patch
    if (!settings?.advanced?.demo) {
      window.fetch = origFetch;
      demoPatched = false;
      return origFetch(input, init);
    }
    try {
      const url = String(input);
      // Only intercept same-origin Compass service calls
      if (!url.startsWith(location.origin)) return origFetch(input, init);
      const path = url.split('?')[0].replace(/\?_dc=.*$/, '');
      const answer = PATH_ANSWERS[path] || (path.startsWith('/Services/ActionCentre.svc/') ? PATH_ANSWERS['/Services/ActionCentre.svc/GetActionCentre'] : null);
      if (!answer) return origFetch(input, init);
      if (init && init.signal && init.signal.aborted) throw new Error('AbortError');
      const payload = answer();
      return new Response(JSON.stringify({ d: payload.d ?? payload }), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    } catch (err) {
      // Any problem with the mock falls through to the real fetch so demo mode can never break Compass
      return origFetch(input, init);
    }
  };
}

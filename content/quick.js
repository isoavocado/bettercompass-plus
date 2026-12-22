// Sidebar quick actions: one-tap shortcuts shown above the sidebar pages. Deliberately separate from the
// page list, so the sliding pill, drag geometry and page groups are untouched. Saved as settings.nav.quick.
const NAV_QUICK_ACTIONS = [
  { id: 'search', label: 'Search', icon: 'search', kind: 'action' },
  { id: 'customise', label: 'Customise', icon: 'settings', kind: 'action' },
  { id: 'original', label: 'Show original Compass', icon: 'compass', kind: 'action' },
  { id: 'home', label: 'Home', icon: 'home', kind: 'page' },
  { id: 'timetable', label: 'Calendar', icon: 'calendar', kind: 'page' },
  { id: 'news', label: 'News feed', icon: 'news', kind: 'page' },
  { id: 'tasks', label: 'Learning tasks', icon: 'tasks', kind: 'page' },
  { id: 'events', label: 'Events', icon: 'events', kind: 'page' },
  { id: 'reports', label: 'Reports', icon: 'reports', kind: 'page' },
  { id: 'notifications', label: 'Notifications', icon: 'bell', kind: 'page' },
  { id: 'staff', label: 'Staff', icon: 'staff', kind: 'page' },
  { id: 'rooms', label: 'Locations', icon: 'rooms', kind: 'page' },
  { id: 'classes', label: 'Classes', icon: 'classes', kind: 'page' },
  { id: 'attendance', label: 'Attendance', icon: 'attendance', kind: 'page' },
  { id: 'docs', label: 'School docs', icon: 'book', kind: 'page' },
  { id: 'health', label: 'Health check', icon: 'medical', kind: 'page' },
  { id: 'changelog', label: "What's new", icon: 'whatsnew', kind: 'page' },
];
const NAV_QUICK_IDS = new Set(NAV_QUICK_ACTIONS.map(a => a.id));
const NAV_QUICK_MAX = 6;
const NAV_QUICK_DEFAULT = ['search', 'timetable', 'tasks', 'notifications'];
const NAV_PINNED_MAX = 3;

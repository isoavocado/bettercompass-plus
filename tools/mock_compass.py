"""A small stand-in for a school's Compass, used by the probe harness.

It serves:
  * "/"                       a Compass-like page the extension can take over
  * "/Services/..."           JSON answers for the handful of calls the UI makes

The page is deliberately plain: the extension replaces the whole page anyway.
What matters is that the API answers have the shape the extension expects, so
the pages render real cards and the glass layer has something to draw.
"""

import datetime as dt
import json
import random
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# A tiny picture, served wherever a signed photo address is asked for.
MOCK_PHOTO = b'<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#5b8def"/></svg>'


PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Compass</title>
<style>
  html, body { margin: 0; height: 100%; }
  body {
    font: 15px/1.5 system-ui, sans-serif; color: #222;
    background: linear-gradient(135deg, #dfe9ff, #fff 40%, #ffe9f0);
    background-color: #eef2ff;
  }
  /* a busy backdrop: the glass has something to bend */
  .bg-art { position: fixed; inset: 0; pointer-events: none;
    background:
      radial-gradient(60vw 60vh at 15% 20%, #ffd16688, transparent 60%),
      radial-gradient(50vw 50vh at 85% 30%, #06d6a055, transparent 60%),
      radial-gradient(70vw 60vh at 50% 90%, #ef476f55, transparent 60%);
  }
  .skeleton { padding: 40px; max-width: 900px; }
  .skeleton h1 { font-size: 28px; }
  .skeleton p { color: #555; }
  .row { height: 12px; margin: 10px 0; border-radius: 6px; background: #00000018; }
  .row:nth-child(2) { width: 80%; } .row:nth-child(3) { width: 60%; }
</style>
</head>
<body>
<div class="bg-art"></div>
<div class="skeleton">
  <h1>Compass</h1>
  <p>Mock school portal (probe harness).</p>
  <div class="row"></div><div class="row"></div><div class="row"></div>
</div>
<!-- the school's favourites (the star menu), as the real Compass page carries it -->
<nav id="mnuContainer">
  <ul>
    <li><span aria-label="Favourite" title="Favourite" class="fa-star">&#9733;</span>
      <ul>
        <li><a href="https://beyondblue.org.au">Beyond Blue</a></li>
        <li><a href="https://boxofbooks.io">Box of Books</a></li>
        <li><a href="https://clickviewapp.com">ClickView</a></li>
        <li><a href="https://headspace.org.au">Headspace</a></li>
        <li><a href="https://concordinfiniti.com">Library</a></li>
        <li><a href="https://lifeline.org.au">Lifeline</a></li>
        <li><a href="https://onguardv3.com.au">OnGuard</a></li>
        <li><a href="https://educatorimpact.com">Pulse</a></li>
        <li><a href="https://office.com">VCE - SAC Reschedule Form</a></li>
        <li><a href="javascript:void(0)">More</a></li>
      </ul>
    </li>
  </ul>
</nav>
</body>
</html>
"""


def _iso(day, hour, minute=0):
    return dt.datetime(day.year, day.month, day.day, hour, minute).isoformat()


def calendar_events(days=14):
    """A believable fortnight of timetable events."""
    today = dt.date.today()
    events = []
    subjects = [
        ("Mathematics", "MAT8A", "#dbeafe", "#1e3a8a"),
        ("English", "ENG8B", "#dcfce7", "#14532d"),
        ("Science", "SCI8C", "#fef3c7", "#78350f"),
        ("History", "HIS8D", "#fae8ff", "#701a75"),
        ("Physical Education", "PE8E", "#ffedd5", "#7c2d12"),
    ]
    rooms = ["Room 12", "Room 7", "Science Lab 2", "Library", "Gym"]
    for offset in range(-3, days):
        day = today + dt.timedelta(days=offset)
        if day.weekday() > 4:
            continue
        for period in range(1, 6):
            subject, code, bg, fg = subjects[(day.weekday() + period) % len(subjects)]
            start_hour = 8 + (period - 1)
            events.append({
                "instanceId": f"mock-{day.isoformat()}-{period}",
                "activityId": 1000 + period,
                "activityTypeName": "StandardClass",
                "subjectLongName": subject,
                "title": code,
                "period": period,
                "allDay": False,
                "start": _iso(day, start_hour),
                "finish": _iso(day, start_hour + 1),
                "runningStatus": None,
                "backgroundColor": bg,
                "textColor": fg,
                "locations": [{"locationId": 40 + period, "locationName": rooms[period % len(rooms)]}],
                "managers": [{"managerImportIdentifier": "SMI001", "managerUserId": 900 + period}],
                # a lesson plan attached to most lessons, named the way Compass names them
                "lp": ({"name": f"LP: {day.strftime('%d/%m/%Y')} - {start_hour}:00 am",
                        "wnid": 4242, "fileAssetId": "asset-plan"}
                       if period <= 3 else None),
            })
        events.append({
            "instanceId": f"mock-note-{day.isoformat()}",
            "activityId": 5000,
            "activityTypeName": "Notice",
            "subjectLongName": "Notice",
            "title": "School assembly",
            "allDay": True,
            "start": _iso(day, 0),
            "finish": _iso(day, 0),
            "runningStatus": None,
            "locations": [],
            "managers": [],
        })
    return events


def feed_items():
    return [
        {
            "id": "feed-1", "title": "Swimming carnival results",
            "body": "<p>Well done to the Year 8 relay team.</p>",
            "published": dt.datetime.now().isoformat(),
            "author": {"displayName": "Mrs Patel"}, "isRead": False,
            "isSaved": False, "tags": [{"name": "Sport"}],
            "userIdCreator": 901, "createdUserImportIdentifier": "SMI001",
        },
        {
            "id": "feed-2", "title": "Library books due Friday",
            "body": "<p>Please return any borrowed books before Friday.</p>",
            "published": (dt.datetime.now() - dt.timedelta(days=2)).isoformat(),
            "author": {"displayName": "Library"}, "isRead": True,
            "isSaved": False, "tags": [],
            "userIdCreator": 902, "createdUserImportIdentifier": "SMI002",
        },
    ]


def class_feed_items():
    """A class's own news feed: the same shape as the main feed, but the items cannot be saved."""
    now = dt.datetime.now()
    return [
        {
            "feedItemId": 67120, "newsFeedItemId": 5983, "title": "Science fair on Friday",
            "itemContent": "<p>Bring your project along. Parents are welcome from 4pm.</p>",
            "createdTimestamp": now.isoformat(), "start": now.isoformat(),
            "userIdCreator": 7785, "userPhotoPath": "",
            "overrideCreatorName": None, "tags": [{"name": "Class News"}],
            "isRead": True, "isSaved": False, "isPriority": False, "isViewed": True,
            "canComment": False, "canReact": False, "commentCount": 0, "comments": [],
            "reactionCount": [], "viewCount": 57, "attachments": [], "poll": None,
            "chronicleEntryId": None, "feedItemIdParent": None, "feedItems": None,
            "sourceSchoolId": None,
        },
        {
            "feedItemId": 67121, "newsFeedItemId": 5984, "title": "Homework reminder",
            "itemContent": "<p>Chapter 4 questions are due Monday.</p>",
            "createdTimestamp": (now - dt.timedelta(days=1)).isoformat(),
            "start": (now - dt.timedelta(days=1)).isoformat(),
            "userIdCreator": 7786, "userPhotoPath": "",
            "overrideCreatorName": None, "tags": [{"name": "Class News"}],
            "isRead": True, "isSaved": False, "isPriority": False, "isViewed": True,
            "canComment": False, "canReact": False, "commentCount": 0, "comments": [],
            "reactionCount": [], "viewCount": 12, "attachments": [], "poll": None,
            "chronicleEntryId": None, "feedItemIdParent": None, "feedItems": None,
            "sourceSchoolId": None,
        },
    ]


def school_favourites():
    """The links the school has favourited, as the star menu on the Compass home page."""
    return [
        {"title": "Beyond Blue", "url": "https://beyondblue.org.au"},
        {"title": "Box of Books", "url": "https://boxofbooks.io"},
        {"title": "ClickView", "url": "https://clickviewapp.com"},
        {"title": "Headspace", "url": "https://headspace.org.au"},
        {"title": "Library", "url": "https://concordinfiniti.com"},
        {"title": "Lifeline", "url": "https://lifeline.org.au"},
        {"title": "OnGuard", "url": "https://onguardv3.com.au"},
        {"title": "Pulse", "url": "https://educatorimpact.com"},
        {"title": "VCE - SAC Reschedule Form", "url": "https://office.com"},
    ]


def school_documentation():
    """The school's documentation tree, in the shape Wiki.svc/GetSchoolDocumentationNode answers."""
    now = dt.datetime.now()
    stamp = now.isoformat()
    return {
        "id": 1, "name": "School documents", "type": 0,
        "children": [
            {"id": 11, "name": "Policies", "type": 1, "children": [
                {"id": 111, "name": "Attendance policy.pdf", "type": 4,
                 "content": {"fileAssetId": "asset-pol1", "filename": "Attendance policy.pdf"},
                 "createdByUsername": "Mrs Patel", "createdTimestamp": stamp},
                {"id": 112, "name": "Behaviour code.docx", "type": 4,
                 "content": {"fileAssetId": "asset-pol2", "filename": "Behaviour code.docx"},
                 "createdByUsername": "Mr Nguyen",
                 "createdTimestamp": (now - dt.timedelta(days=1)).isoformat()},
            ]},
            {"id": 12, "name": "Curriculum", "type": 1, "children": [
                {"id": 121, "name": "Year 8 overview.txt", "type": 4,
                 "content": {"fileAssetId": "asset-cur1", "filename": "Year 8 overview.txt"},
                 "createdByUsername": "Head of Learning",
                 "createdTimestamp": (now - dt.timedelta(days=20)).isoformat()},
                {"id": 122, "name": "Science program.pdf", "type": 4,
                 "content": {"url": "https://example.com/science.pdf"},
                 "createdByUsername": "Head of Learning",
                 "createdTimestamp": (now - dt.timedelta(days=20)).isoformat()},
            ]},
            {"id": 13, "name": "Forms", "type": 1, "children": [
                {"id": 131, "name": "Excursion consent.pdf", "type": 4,
                 "content": {"fileAssetId": "asset-form1", "filename": "Excursion consent.pdf"},
                 "createdByUsername": "Office", "createdTimestamp": stamp},
            ]},
        ],
    }


def learning_tasks():
    """Tasks in the shape the extension expects (groupName, subjectName, students, ...)."""
    def task(task_id, name, group, subject, due_offset, graded=None, submitted=False):
        due = dt.date.today() + dt.timedelta(days=due_offset)
        student = {
            "id": task_id,
            "userId": 1,
            "submissionStatus": "Submitted" if submitted else "Pending",
            "submissions": ([{"id": task_id * 10, "fileName": "work.pdf",
                              "timestamp": (dt.datetime.now() - dt.timedelta(hours=6)).isoformat()}]
                            if submitted else []),
            "results": ([{"id": graded, "taskGradingItemId": 1, "result": graded, "ordinal": 1}]
                        if graded is not None else []),
        }
        return {
            "id": task_id,
            "name": name,
            "groupName": group,
            "subjectName": subject,
            "description": "<p>Complete the questions on this sheet.</p>",
            "dueDateTimestamp": dt.datetime(due.year, due.month, due.day, 9).isoformat(),
            "hidden": False,
            "important": False,
            "students": [student],
            "gradingItems": [{"id": 1, "name": "Mark", "max": 100, "ordinal": 1, "isPrimaryGrade": True}],
            "submissionItems": [{"id": 1, "name": "Your work"}],
            "securityOptions": [{"userBaseRole": 1, "allowSubmission": True}],
        }

    subjects = [("Mathematics", "8A Mathematics"), ("History", "8D History"),
                ("Art", "8B Art"), ("Science", "8C Science"), ("English", "8E English"),
                ("Music", "8F Music"), ("Geography", "8G Geography")]
    tasks = []
    for n in range(48):
        subject, group = subjects[n % len(subjects)]
        tasks.append(task(700 + n, f"Task {n + 1}: work for {group}", group, subject,
                          (n % 14) - 5,
                          graded=(40 + (n * 7) % 60) if n % 3 else None,
                          submitted=bool(n % 4)))
    return tasks


def class_resources():
    """The wiki tree of files a class has been given, with who shared each one.

    Compass has moved these fields around between versions, so the mock puts them
    where the newest one does: on the node itself.
    """
    stamp = (dt.datetime.now() - dt.timedelta(days=2, hours=3)).isoformat()
    stamp2 = (dt.datetime.now() - dt.timedelta(days=9)).isoformat()
    return {
        "id": 1, "name": "Class resources", "type": 0,
        "children": [
            {
                "id": 11, "name": "Term 4", "type": 0, "children": [
                    {"id": 111, "name": "Worksheet 7.pdf", "type": 4,
                     "content": {"fileAssetId": "asset-111", "filename": "Worksheet 7.pdf"},
                     "userNameCreated": "Mrs Patel", "createdTimestamp": stamp},
                ],
            },
            {"id": 12, "name": "Reading list.docx", "type": 4,
             "content": {"fileAssetId": "asset-12", "filename": "Reading list.docx"},
             "userNameCreated": "Mr Nguyen", "createdTimestamp": stamp2},
            {"id": 13, "name": "Excursion consent", "type": 5,
             "content": {"url": "https://example.com/consent"},
             "userNameCreated": "Mrs Patel", "createdTimestamp": stamp},
        ],
    }


def lesson_plan_html():
    return ("<div><h2>Lesson plan</h2><p>Today: fractions, then the worksheet on page 41.</p>"
            "<ul><li>Warm-up: 5 questions</li><li>Work through the sheet</li></ul></div>").encode("utf-8")


def lesson(instance_id, period=1):
    """One lesson, in the shape Activity.svc/GetLessonsByInstanceIdQuick answers."""
    today = dt.date.today()
    day = today + dt.timedelta(days=(period - 1) % 5)
    subject = ["Mathematics", "English", "Science", "History", "Physical Education"][period % 5]
    start_hour = 8 + period
    return {
        "id": instance_id,
        "ActivityImportIdentifier": f"{subject[:3].upper()}8A",
        "ActivityDisplayName": f"8A {subject}",
        "ActivitySingular": "Class",
        "SubjectName": subject,
        "name": f"{subject} lesson",
        "st": _iso(day, start_hour),
        "fn": _iso(day, start_hour + 1),
        "RunningStatus": True,
        "CurrentInstance": period == 1,
        "AttendeeCount": 24,
        "managers": [{"ManagerImportIdentifier": "SMI001", "ManagerUserId": 901,
                      "ManagerTextReadable": "Mrs Patel", "ManagerPhotoPath": "/download/secure/cdn/photo-901?verify=abc"}],
        "LocationDetails": {"longName": "Room 12", "building": "Main", "seatNumber": 30, "computerNumber": 0},
        "lp": {"name": f"LP: {day.strftime('%d/%m/%Y')} - {start_hour}:00 am",
               "wnid": 4242, "fileAssetId": "asset-plan"},
    }


def class_lessons(instance_id):
    """The class's lessons, in the shape GetLessonsByInstanceId answers."""
    return [lesson(f"mock-{i}", i) for i in range(1, 6)]


def chronicle():
    """A few Chronicle entries: the school's record about you."""
    now = dt.datetime.now()
    out = []
    for n, (name, category, rating, points, text) in enumerate([
        ("Commendation", "Commendation", 1, 5,
         "Well done on your participation and for representing your team."),
        ("Detention", "Detention", 3, -2,
         "You were late to class and were asked to stay back."),
        ("Merit", "Merit", 2, 3,
         "A good piece of work in Design and Technology this week."),
    ]):
        entry_id = 700000 + n
        out.append({
            "parentEntryId": entry_id,
            "chronicleEntries": [{
                "id": entry_id,
                "entryId": entry_id,
                "name": name,
                "categoryName": category,
                "categoryId": 26,
                "templateName": name,
                "rating": rating,
                "points": points,
                "createdTimestamp": (now - dt.timedelta(days=n)).replace(hour=9, minute=0, second=0, microsecond=0).isoformat(),
                "occurredTimestamp": (now - dt.timedelta(days=n)).replace(hour=9, minute=0, second=0, microsecond=0).isoformat(),
                "userNameCreated": "teacher name",
                "userIdCreator": 7804,
                "inputFields": [
                    {"id": 1, "name": "Overview", "value": text, "isPrimaryField": True},
                    {"id": 2, "name": "Details", "value": ""},
                ],
                "attachments": [],
                "feedComments": [],
            }],
        })
    return {"total": len(out), "data": out}


def action_centre():
    """A couple of events, in the shape the events page expects."""
    now = dt.datetime.now()
    return [
        {
            "id": 9001,
            "name": "Swimming carnival",
            "start": now.replace(hour=9, minute=0, second=0, microsecond=0).isoformat(),
            "finish": (now + dt.timedelta(hours=3)).replace(microsecond=0).isoformat(),
            "place": "Sports centre",
            "description": "<p>Bring your swimmers cap and a towel.</p>",
            "about": "<p>The annual swimming carnival. Come along and cheer.</p>",
            "bring": "Swimmers cap, towel, goggles",
            "dressCode": "School sports uniform",
            "sessions": [{"id": 1, "name": "Heats", "start": now.isoformat()}],
            "requiresConsent": False,
            "requiresPayment": False,
            "cost": 0,
            "paid": 0,
            "optIn": False,
            "canConsent": False,
        },
        {
            "id": 9002,
            "name": "Debate club",
            "start": (now + dt.timedelta(days=3)).replace(hour=15, minute=0, second=0, microsecond=0).isoformat(),
            "finish": (now + dt.timedelta(days=3, hours=1)).replace(microsecond=0).isoformat(),
            "place": "Library",
            "description": "<p>Weekly debate club.</p>",
            "about": "<p>Talk about anything, argue about everything.</p>",
            "sessions": [],
            "requiresConsent": True,
            "canConsent": True,
            "requiresPayment": False,
            "cost": 0,
            "paid": 0,
        },
    ]


def staff():
    return [
        {"id": 900 + n, "importIdentifier": f"SMI{n:03d}",
         "firstName": f"Teacher{n}", "lastName": f"Surname{n}",
         "displayName": f"Teacher{n} Surname{n}", "email": f"t{n}@school.test",
         # the signed photo address Compass hands out for a person
         "pv": f"mockphoto_{n}?requestguid=mock-guid-{n}&verify=9999999999-mocksignature"}
        for n in range(1, 13)
    ]


def locations():
    return [
        {"locationId": 40 + n, "locationName": f"Room {40 + n}", "buildingName": "Main"}
        for n in range(1, 10)
    ]


def terms():
    year = dt.date.today().year
    return [
        {"termId": 1, "name": "Term 1", "startDate": f"{year}-01-01", "endDate": f"{year}-04-01"},
        {"termId": 2, "name": "Term 2", "startDate": f"{year}-04-02", "endDate": f"{year}-07-01"},
        {"termId": 3, "name": "Term 3", "startDate": f"{year}-07-02", "endDate": f"{year}-12-20"},
    ]


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):        # keep the harness output readable
        pass

    def _send(self, payload, status=200):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in ("/", "/index.html", "/login.aspx"):
            page = PAGE.replace("</body>",
                '<script type="text/plain" id="cct-probe-css">' + self.server.css + '</script></body>')
            body = page.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            if self.server.restrict_csp:
                self.send_header("Content-Security-Policy",
                    "default-src 'self'; script-src 'self' 'unsafe-inline'; "
                    "style-src 'self'; connect-src 'self'; img-src 'self' data:; font-src 'self'")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        # the extension's stylesheet, served like the extension's own files
        if path.startswith("/__cct/") and path.endswith(".css") and self.server.css:
            body = self.server.css.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/css; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        # a staff photo, at the signed address Compass uses
        if path.startswith("/download/secure/cdn/"):
            body = MOCK_PHOTO
            self.send_response(200)
            self.send_header("Content-Type", "image/svg+xml")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        # a shared file (Services/FileAssets.svc/DownloadFile): the lesson plan, a PDF or a text file
        if path.startswith("/Services/FileAssets.svc/DownloadFile"):
            file_id = ""
            if "?" in self.path:
                for pair in self.path.split("?", 1)[1].split("&"):
                    if pair.startswith("id="):
                        file_id = pair[3:]
            if file_id == "asset-cur1":
                body = b"Year 8 overview\n\nTerm 1 topics, assessment dates and the reading list."
                ctype = "text/plain; charset=utf-8"
            elif file_id in ("asset-pol1", "asset-form1"):
                body = b"%PDF-1.4\n% mock pdf for " + file_id.encode() + b"\n"
                ctype = "application/pdf"
            else:
                body = lesson_plan_html()
                ctype = "text/html; charset=utf-8"
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self._send({"d": []})

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        body = b""
        if length:
            try:
                body = self.rfile.read(length)
            except OSError:
                body = b""
        path = self.path.split("?")[0]
        try:
            request = json.loads(body or b"{}")
        except ValueError:
            request = {}
        answers = {
            "/Services/Calendar.svc/GetCalendarEventsByUser": calendar_events(),
            "/Services/Feed.svc/GetFeedItems": feed_items(),
            "/Services/User.svc/GetAllStaffWithoutActiveAt": staff(),
            "/Services/ReferenceDataCache.svc/GetAllLocations": locations(),
            "/Services/ReferenceDataCache.svc/GetAllTerms": terms(),
        }
        if path in answers:
            self._send({"d": answers[path]})
            return
        if path.endswith("GetAllLearningTasksByUserId"):
            # the real service pages the list: page 1, page 2, ... and the last page is short
            every = learning_tasks()
            page = max(1, int(request.get("page") or 1))
            limit = int(request.get("limit") or 20)
            start = (page - 1) * limit
            self._send({"d": every[start:start + limit]})
            return
        if path.endswith("GetUserChronicleFeedThin"):
            self._send({"d": chronicle()})
            return
        if path.endswith("GetActivityAndSubjectResourcesNode"):
            self._send({"d": class_resources()})
            return
        if path.endswith("GetLessonsByInstanceIdQuick"):
            self._send({"d": lesson(str(request.get("instanceId") or "mock-1"))})
            return
        if path.endswith("GetLessonsByInstanceId"):
            self._send({"d": class_lessons(str(request.get("instanceId") or "mock-1"))})
            return
        if path.startswith("/Services/ActionCentre.svc/"):
            self._send({"d": action_centre()})
            return
        if path.endswith("GetUserDetailsBlobByUserId"):
            self._send({"d": {"userId": 1, "userFirstName": "Test", "userLastName": "Student",
                              "userPreferredName": "Test", "userDisplayCode": "139995",
                              "userYearLevel": "Year 9", "userYearLevelId": 9,
                              "userFormGroup": "9A", "userCampus": "Main campus"}})
            return
        if path.endswith("GetFeedItemsByActivityId"):
            self._send({"d": class_feed_items()})
            return
        if path.endswith("GetHeaderImageUrlByActivityId"):
            self._send({"d": "assetPath/Pix/ActivityHeader/Health.svg"})
            return
        if path.endswith("GetSchoolDocumentationNode"):
            self._send({"d": school_documentation()})
            return
        self._send({"d": []})


class MockCompass:
    """The mock server, on its own thread."""

    def __init__(self, port=0, css="", restrict_csp=False):
        self.server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
        self.server.daemon_threads = True
        self.server.css = css
        self.server.restrict_csp = restrict_csp
        self.port = self.server.server_address[1]
        self._thread = None

    @property
    def origin(self):
        return f"http://127.0.0.1:{self.port}"

    def start(self):
        self._thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self._thread.start()
        return self

    def stop(self):
        self.server.shutdown()
        self.server.server_close()

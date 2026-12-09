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


def feed_items():
    return [
        {
            "id": "feed-1", "title": "Swimming carnival results",
            "body": "<p>Well done to the Year 8 relay team.</p>",
            "published": dt.datetime.now().isoformat(),
            "author": {"displayName": "Mrs Patel"}, "isRead": False,
            "isSaved": False, "tags": [{"name": "Sport"}],
        },
        {
            "id": "feed-2", "title": "Library books due Friday",
            "body": "<p>Please return any borrowed books before Friday.</p>",
            "published": (dt.datetime.now() - dt.timedelta(days=2)).isoformat(),
            "author": {"displayName": "Library"}, "isRead": True,
            "isSaved": False, "tags": [],
        },
    ]


def learning_tasks():
    return [
        {
            "taskId": 501, "activityId": 1001, "title": "Algebra worksheet",
            "dueDate": (dt.date.today() + dt.timedelta(days=2)).isoformat(),
            "subjectLongName": "Mathematics", "className": "8A Mathematics",
            "status": "Pending", "description": "<p>Complete questions 1 to 12.</p>",
            "submissions": [],
        },
        {
            "taskId": 502, "activityId": 1002, "title": "Essay: causes of the war",
            "dueDate": (dt.date.today() - dt.timedelta(days=3)).isoformat(),
            "subjectLongName": "History", "className": "8D History",
            "status": "Submitted", "description": "<p>Two pages, handwritten or typed.</p>",
            "submissions": [{"id": 1, "submittedDate": dt.datetime.now().isoformat(), "status": "Submitted"}],
            "grading": [{"grade": "B+", "outOf": 10, "isOverdue": False}],
        },
    ]


def staff():
    return [
        {"userId": 900 + n, "importIdentifier": f"SMI{n:03d}",
         "firstName": f"Teacher{n}", "lastName": f"Surname{n}",
         "displayName": f"Teacher{n} Surname{n}", "email": f"t{n}@school.test"}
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
        if path in ("/", "/index.html"):
            body = PAGE.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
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
        self._send({"d": []})

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length:
            try:
                self.rfile.read(length)
            except OSError:
                pass
        path = self.path.split("?")[0]
        answers = {
            "/Services/Calendar.svc/GetCalendarEventsByUser": calendar_events(),
            "/Services/Feed.svc/GetFeedItems": feed_items(),
            "/Services/LearningTasks.svc/GetAllLearningTasksByUserId": learning_tasks(),
            "/Services/User.svc/GetAllStaffWithoutActiveAt": staff(),
            "/Services/ReferenceDataCache.svc/GetAllLocations": locations(),
            "/Services/ReferenceDataCache.svc/GetAllTerms": terms(),
        }
        if path in answers:
            self._send({"d": answers[path]})
            return
        if path.endswith("GetUserDetailsBlobByUserId"):
            self._send({"d": {"userId": 1, "firstName": "Test", "lastName": "Student",
                              "displayCode": "123456"}})
            return
        self._send({"d": []})


class MockCompass:
    """The mock server, on its own thread."""

    def __init__(self, port=0, css=""):
        self.server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
        self.server.daemon_threads = True
        self.server.css = css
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

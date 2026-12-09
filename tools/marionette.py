"""A very small client for Marionette, Firefox's built-in remote-control protocol.

Only what the probe harness needs: connect, send commands, read replies. No
third-party packages, so the harness runs anywhere Python 3 does.

Wire format on the socket is "<byte-length>:<json>":

    command  = [0, messageId, name, parameters]
    response = [1, messageId, error, result]

The server greets us with a one-off handshake object before any command.
"""

import json
import socket
import time


class MarionetteError(RuntimeError):
    """Raised when Firefox answers a command with an error."""


class Marionette:
    def __init__(self, host="127.0.0.1", port=2828, timeout=180):
        self.host = host
        self.port = port
        self.timeout = timeout
        self._sock = None
        self._buf = b""
        self._msg_id = 0

    # -- connection ---------------------------------------------------
    def connect(self, deadline=90):
        """Wait for Firefox to open its Marionette port, then shake hands."""
        end = time.time() + deadline
        last = None
        while time.time() < end:
            try:
                sock = socket.create_connection((self.host, self.port), timeout=5)
                sock.settimeout(self.timeout)
                self._sock = sock
                self._read_packet()              # the handshake
                return self
            except OSError as exc:
                last = exc
                time.sleep(0.5)
        raise MarionetteError(
            f"could not reach marionette on {self.host}:{self.port}: {last}")

    def close(self):
        try:
            if self._sock:
                self._sock.close()
        except OSError:
            pass
        self._sock = None

    # -- packets ------------------------------------------------------
    def _read_exact(self, count):
        while len(self._buf) < count:
            chunk = self._sock.recv(65536)
            if not chunk:
                raise MarionetteError("marionette closed the connection")
            self._buf += chunk
        out, self._buf = self._buf[:count], self._buf[count:]
        return out

    def _read_packet(self):
        head = b""
        while True:
            char = self._sock.recv(1)
            if not char:
                raise MarionetteError("marionette closed the connection")
            head += char
            if char == b":":
                break
        length = int(head[:-1])
        return json.loads(self._read_exact(length).decode("utf-8"))

    def _send_packet(self, obj):
        payload = json.dumps(obj).encode("utf-8")
        self._sock.sendall(str(len(payload)).encode("ascii") + b":" + payload)

    # -- commands -----------------------------------------------------
    def command(self, name, params=None):
        self._msg_id += 1
        message_id = self._msg_id
        self._send_packet([0, message_id, name, params or {}])
        while True:
            packet = self._read_packet()
            if not isinstance(packet, list) or len(packet) < 4:
                continue                       # an event we do not care about
            kind, packet_id, error, result = packet[:4]
            if kind != 1 or packet_id != message_id:
                continue
            if error:
                message = error.get("message") or error.get("error") or error
                raise MarionetteError(f"{name}: {message}")
            return result

    # -- a few commands used by the harness ---------------------------
    def new_session(self):
        """Start a WebDriver session (Marionette needs one before other commands)."""
        return self.command("WebDriver:NewSession",
                            {"capabilities": {"alwaysMatch": {}}})

    def install_extension(self, path, temporary=True):
        return self.command("Addon:Install",
                            {"path": str(path), "temporary": temporary})

    def navigate(self, url):
        return self.command("WebDriver:Navigate", {"url": url})

    def set_timeouts(self, script=None, page_load=None, implicit=None):
        params = {}
        if script is not None:
            params["script"] = script
        if page_load is not None:
            params["pageLoad"] = page_load
        if implicit is not None:
            params["implicit"] = implicit
        return self.command("WebDriver:SetTimeouts", params)

    def execute_async(self, script, args=None, sandbox=None):
        params = {"script": script, "args": args or [], "newSandbox": False}
        if sandbox:
            params["sandbox"] = sandbox
        return self._unwrap(self.command("WebDriver:ExecuteAsyncScript", params))

    def execute(self, script, args=None, sandbox=None):
        params = {"script": script, "args": args or [], "newSandbox": False}
        if sandbox:
            params["sandbox"] = sandbox
        return self._unwrap(self.command("WebDriver:ExecuteScript", params))

    @staticmethod
    def _unwrap(result):
        """WebDriver answers come wrapped as {"value": ...}."""
        if isinstance(result, dict) and "value" in result:
            return result["value"]
        return result

    def set_window_rect(self, width, height):
        return self.command("WebDriver:SetWindowRect",
                            {"width": int(width), "height": int(height),
                             "x": 0, "y": 0})

    def screenshot(self, path):
        import base64
        data = self._unwrap(self.command("WebDriver:TakeScreenshot", {"full": True}))
        if isinstance(data, dict):
            data = data.get("value") or ""
        with open(path, "wb") as handle:
            handle.write(base64.b64decode(data))
        return path

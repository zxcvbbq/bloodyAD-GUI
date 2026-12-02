"""Launch the portable bundle, capture the window, and read the engine log.

    python tools/check_portable.py [path/to/bloodyad.exe]
"""
import ctypes
import ctypes.wintypes as wt
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXE = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "dist-portable" / "bloodyAD" / "bloodyad.exe"
OUT = ROOT / "window.png"
LOG = Path(os.environ["TEMP"]) / "bloodyad-engine.log"

user32 = ctypes.windll.user32


def find_window(pid: int, timeout: float = 40.0):
    """A visible window titled bloodyAD owned by the launched process."""
    deadline = time.time() + timeout
    while time.time() < deadline:
        found = []

        @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
        def cb(hwnd, _lp):
            if not user32.IsWindowVisible(hwnd):
                return True
            n = user32.GetWindowTextLengthW(hwnd)
            if n == 0:
                return True
            buf = ctypes.create_unicode_buffer(n + 1)
            user32.GetWindowTextW(hwnd, buf, n + 1)
            owner = wt.DWORD()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
            if buf.value.casefold() == "bloodyad" and owner.value == pid:
                found.append(hwnd)
            return True

        user32.EnumWindows(cb, None)
        if found:
            return found[0]
        time.sleep(0.5)
    return None


proc = subprocess.Popen([str(EXE)])
print("launched pid", proc.pid, flush=True)

hwnd = find_window(proc.pid)
if not hwnd:
    print("WINDOW NOT FOUND", flush=True)
    proc.terminate()
    sys.exit(1)

time.sleep(6.0)
user32.SetForegroundWindow(hwnd)
time.sleep(0.8)
# PrintWindow reaches the WebView surface even when another window is on top.
sys.path.insert(0, str(Path(__file__).parent))
import capture_window  # noqa: E402

capture_window.capture(hwnd, OUT)

if LOG.exists():
    print("--- engine log ---", flush=True)
    print(LOG.read_text(encoding="utf-8", errors="replace")[-3000:], flush=True)
else:
    print("engine log missing at", LOG, flush=True)

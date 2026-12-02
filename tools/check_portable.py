"""Launch the portable bundle, capture the window, and read the engine log."""
import ctypes
import ctypes.wintypes as wt
import os
import subprocess
import sys
import time
from pathlib import Path

from PIL import ImageGrab

EXE = Path(r"E:\Cert\CRTO\BloodyAD\dist-portable\bloodyAD\bloodyad.exe")
OUT = Path(r"E:\Cert\CRTO\BloodyAD\.impeccable\review\portable-native.png")
LOG = Path(os.environ["TEMP"]) / "bloodyad-engine.log"

user32 = ctypes.windll.user32


def find_window(title: str, timeout: float = 40.0):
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
            if title.casefold() == buf.value.casefold():
                found.append(hwnd)
            return True

        user32.EnumWindows(cb, None)
        if found:
            return found[0]
        time.sleep(0.5)
    return None


proc = subprocess.Popen([str(EXE)])
print("launched pid", proc.pid, flush=True)

hwnd = find_window("bloodyAD")
if not hwnd:
    print("WINDOW NOT FOUND", flush=True)
    proc.terminate()
    sys.exit(1)

time.sleep(6.0)
rect = wt.RECT()
user32.GetWindowRect(hwnd, ctypes.byref(rect))
box = (rect.left, rect.top, rect.right, rect.bottom)
print("window box", box, flush=True)

user32.SetForegroundWindow(hwnd)
time.sleep(0.8)
img = ImageGrab.grab(bbox=box)
OUT.parent.mkdir(parents=True, exist_ok=True)
img.save(OUT)
print("saved", OUT, img.size, flush=True)

if LOG.exists():
    print("--- engine log ---", flush=True)
    print(LOG.read_text(encoding="utf-8", errors="replace")[-3000:], flush=True)
else:
    print("engine log missing at", LOG, flush=True)

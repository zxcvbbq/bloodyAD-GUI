"""Launch the built desktop app, wait for its window, and capture it.

Used to verify the native Tauri window renders (not just the Vite preview).
"""
import ctypes
import ctypes.wintypes as wt
import subprocess
import sys
import time
from pathlib import Path

from PIL import ImageGrab

ROOT = Path(__file__).resolve().parents[1]
EXE = ROOT / "gui" / "src-tauri" / "target" / "release" / "bloodyad.exe"
OUT = ROOT / ".impeccable" / "review" / "desktop-native.png"

user32 = ctypes.windll.user32


def find_window(title_part: str, timeout: float = 30.0):
    dwm = []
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
            if title_part.lower() in buf.value.lower():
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

# give the webview a beat to paint
time.sleep(4.0)
rect = wt.RECT()
user32.GetWindowRect(hwnd, ctypes.byref(rect))
box = (rect.left, rect.top, rect.right, rect.bottom)
print("window box", box, flush=True)

# bring to front
user32.SetForegroundWindow(hwnd)
time.sleep(0.8)
img = ImageGrab.grab(bbox=box)
OUT.parent.mkdir(parents=True, exist_ok=True)
img.save(OUT)
print("saved", OUT, img.size, flush=True)

# leave the app running so the operator can use it

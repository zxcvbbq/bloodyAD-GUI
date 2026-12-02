"""Check a built exe: the app opens and no console window appears beside it.

Watches the whole run, including a normal window close, and fails on any new
console window or if the app window never appears.

    python tools/check_gui.py path/to/bloodyad.exe
"""
import ctypes
import ctypes.wintypes as wt
import subprocess
import sys
import time
from pathlib import Path

user32 = ctypes.windll.user32
kernel32 = ctypes.windll.kernel32
TH32CS_SNAPPROCESS = 0x2
PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
CONSOLE_CLASSES = ("ConsoleWindowClass", "CASCADIA_HOSTING_WINDOW_CLASS")


def pid_of(hwnd):
    pid = wt.DWORD()
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    return pid.value


def image_of(pid):
    h = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
    if not h:
        return ""
    buf = ctypes.create_unicode_buffer(512)
    size = wt.DWORD(512)
    ok = kernel32.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(size))
    kernel32.CloseHandle(h)
    return Path(buf.value).name if ok else ""


def tree(pids):
    """Expand a set of root pids with every descendant."""
    snapshot = kernel32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)

    class PE32(ctypes.Structure):
        _fields_ = [
            ("dwSize", wt.DWORD),
            ("cntUsage", wt.DWORD),
            ("th32ProcessID", wt.DWORD),
            ("th32DefaultHeapID", ctypes.POINTER(ctypes.c_ulong)),
            ("th32ModuleID", wt.DWORD),
            ("cntThreads", wt.DWORD),
            ("th32ParentProcessID", wt.DWORD),
            ("pcPriClassBase", ctypes.c_long),
            ("dwFlags", wt.DWORD),
            ("szExeFile", ctypes.c_char * 260),
        ]

    pairs, entry = [], PE32()
    entry.dwSize = ctypes.sizeof(entry)
    if kernel32.Process32First(snapshot, ctypes.byref(entry)):
        while True:
            pairs.append((entry.th32ProcessID, entry.th32ParentProcessID))
            if not kernel32.Process32Next(snapshot, ctypes.byref(entry)):
                break
    kernel32.CloseHandle(snapshot)
    roots, changed = set(pids), True
    while changed:
        changed = False
        for pid, parent in pairs:
            if parent in roots and pid not in roots:
                roots.add(pid)
                changed = True
    return roots


def windows(roots):
    """Visible console windows whose process is in roots; app windows by title."""
    consoles, apps = [], []

    @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    def cb(hwnd, _lp):
        if not user32.IsWindowVisible(hwnd):
            return True
        cls = ctypes.create_unicode_buffer(64)
        user32.GetClassNameW(hwnd, cls, 64)
        title = ctypes.create_unicode_buffer(256)
        user32.GetWindowTextW(hwnd, title, 256)
        pid = pid_of(hwnd)
        image = image_of(pid)
        # A console started by the app can report a console host or the child
        # itself as owner, so tree membership is the reliable link.
        if cls.value in CONSOLE_CLASSES and pid in roots:
            consoles.append((image, pid, title.value))
        if title.value.casefold() == "bloodyad" and pid in roots:
            apps.append(hwnd)
        return True

    user32.EnumWindows(cb, None)
    return consoles, apps


exe = Path(sys.argv[1]).resolve()
proc = subprocess.Popen([str(exe)])
seen_consoles, app_hwnd, deadline = [], None, time.time() + 40
try:
    while time.time() < deadline and app_hwnd is None and proc.poll() is None:
        consoles, apps = windows(tree({proc.pid}))
        for c in consoles:
            if c not in seen_consoles:
                seen_consoles.append(c)
        if apps:
            app_hwnd = apps[0]
        time.sleep(0.2)

    if proc.poll() is not None:
        print(f"FAIL: the app exited with code {proc.returncode} before opening a window")
        sys.exit(1)
    if app_hwnd is None:
        print("FAIL: no app window appeared within 40 seconds")
        sys.exit(1)

    # Let the engine start, then close the window normally so the destroyed
    # handler and its taskkill run.
    end = time.time() + 10
    while time.time() < end and proc.poll() is None:
        consoles, apps = windows(tree({proc.pid}))
        for c in consoles:
            if c not in seen_consoles:
                seen_consoles.append(c)
        time.sleep(0.2)
    user32.PostMessageW(app_hwnd, 0x0010, 0, 0)  # WM_CLOSE
    end = time.time() + 15
    while time.time() < end and proc.poll() is None:
        consoles, _ = windows(tree({proc.pid}))
        for c in consoles:
            if c not in seen_consoles:
                seen_consoles.append(c)
        time.sleep(0.2)
    exited = proc.poll() is not None
finally:
    if proc.poll() is None:
        proc.kill()

for image, pid, title in seen_consoles:
    print(f"console window: {image or '?'} pid={pid} {title!r}")
print(f"app window: opened")
print(f"app exited after close: {exited}")
print(f"console windows during the run: {len(seen_consoles)}")
sys.exit(0 if not seen_consoles and exited else 1)

"""Launch the exe, then attribute any visible console window to a process."""
import ctypes
import ctypes.wintypes as wt
import subprocess
import sys
import time
from pathlib import Path

user32 = ctypes.windll.user32
kernel32 = ctypes.windll.kernel32

exe = Path(sys.argv[1])
proc = subprocess.Popen([str(exe)])
time.sleep(8)


def pid_of(hwnd):
    pid = wt.DWORD()
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    return pid.value


def name_of(pid):
    h = kernel32.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
    if not h:
        return "?"
    buf = ctypes.create_unicode_buffer(512)
    size = wt.DWORD(512)
    ok = kernel32.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(size))
    kernel32.CloseHandle(h)
    return Path(buf.value).name if ok else "?"


rows = []


@ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
def cb(hwnd, _lp):
    if not user32.IsWindowVisible(hwnd):
        return True
    cls = ctypes.create_unicode_buffer(64)
    user32.GetClassNameW(hwnd, cls, 64)
    if cls.value in ("ConsoleWindowClass", "CASCADIA_HOSTING_WINDOW_CLASS"):
        pid = pid_of(hwnd)
        title = ctypes.create_unicode_buffer(256)
        user32.GetWindowTextW(hwnd, title, 256)
        rows.append((name_of(pid), pid, title.value))
    return True


user32.EnumWindows(cb, None)
print("app pid:", proc.pid, name_of(proc.pid))
for name, pid, title in rows:
    print(f"console window: {name} pid={pid} {title!r}")
print("consoles owned by python/bloodyad:", sum(1 for n, _, _ in rows if n in ("python.exe", "bloodyad.exe")))
proc.terminate()

// Windows 11 power throttling ("efficiency mode") runs hidden background processes on slow, power-saving
// cores. The Kokoro narration worker has no window, so Windows throttled it: measured 7.6-8.4 s for a
// sentence that takes 1.2 s once throttling is off (i5-13450HX, mains power). Priority alone did not help.
// This asks Windows never to throttle a given process. It changes only that process, for its lifetime.
import { execFile } from 'node:child_process';

const SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class AtlasPowerThrottle {
  [StructLayout(LayoutKind.Sequential)]
  public struct State { public uint Version; public uint ControlMask; public uint StateMask; }
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetProcessInformation(IntPtr process, int infoClass, ref State info, uint size);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  public static bool Disable(int pid) {
    IntPtr h = OpenProcess(0x0200 | 0x0400, false, pid);
    if (h == IntPtr.Zero) return false;
    var s = new State { Version = 1, ControlMask = 1, StateMask = 0 };
    bool ok = SetProcessInformation(h, 4, ref s, (uint)Marshal.SizeOf(typeof(State)));
    CloseHandle(h);
    return ok;
  }
}
"@
if (-not [AtlasPowerThrottle]::Disable([int]$env:ATLAS_PID)) { exit 2 }
`;

/** Ask Windows to run this process at full speed. Resolves false where unsupported or if Windows refuses. */
export function keepFullSpeed(pid: number): Promise<boolean> {
  if (process.platform !== 'win32' || !Number.isInteger(pid) || pid <= 0) return Promise.resolve(false);
  return new Promise((resolve) =>
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', SCRIPT],
      { env: { ...process.env, ATLAS_PID: String(pid) }, windowsHide: true, timeout: 30000 },
      (error) => resolve(!error),
    ),
  );
}

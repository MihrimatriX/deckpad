using System.Diagnostics;
using System.Runtime.InteropServices;
using StudioHub.Core.Helper;
using static StudioHub.Platform.Native;

namespace StudioHub.Platform;

/// <summary>DeckPad'in bilgisayar eylemlerini Windows'ta gerçekleştirir.</summary>
public sealed class WindowsPc : IPcPlatform
{
    // Genişletilmiş tuşlar: bu bayrak olmadan ok tuşları sayısal tuş takımı gibi algılanır.
    private static readonly HashSet<ushort> Extended =
    [
        0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, // PgUp, PgDn, End, Home, oklar
        0x2C, 0x2D, 0x2E, // PrintScreen, Insert, Delete
        0x5B, 0x5C, 0x5D, // Win, Win, Menü
        0x6F, 0x90, // Num /, NumLock
        0xA3, 0xA5, // sağ Ctrl, sağ Alt
        0xA6, 0xA7, 0xA8, 0xA9, 0xAA, 0xAB, 0xAC, // tarayıcı tuşları
        0xAD, 0xAE, 0xAF, 0xB0, 0xB1, 0xB2, 0xB3, 0xB4, 0xB5, 0xB6, 0xB7, // ses ve medya
    ];

    private static readonly int InputSize = Marshal.SizeOf<INPUT>();

    private static INPUT Key(ushort vk, bool up)
    {
        var flags = up ? KEYEVENTF_KEYUP : 0;
        if (Extended.Contains(vk)) flags |= KEYEVENTF_EXTENDEDKEY;
        return new INPUT
        {
            type = INPUT_KEYBOARD,
            U = new InputUnion { ki = new KEYBDINPUT { wVk = vk, wScan = (ushort)MapVirtualKeyW(vk, 0), dwFlags = flags } },
        };
    }

    private static void Send(List<INPUT> inputs)
    {
        if (inputs.Count == 0) return;
        var sent = SendInput((uint)inputs.Count, inputs.ToArray(), InputSize);
        if (sent != inputs.Count)
            throw new InvalidOperationException("Tuşlar gönderilemedi. Yönetici olarak açık bir pencereye tuş gönderilemez.");
    }

    public Task SendKeysAsync(KeyCombo combo) => Task.Run(() =>
    {
        var list = new List<INPUT>();
        foreach (var m in combo.Modifiers) list.Add(Key(m, false));
        list.Add(Key(combo.Key, false));
        list.Add(Key(combo.Key, true));
        for (var i = combo.Modifiers.Count - 1; i >= 0; i--) list.Add(Key(combo.Modifiers[i], true));
        Send(list);
    });

    public Task TypeTextAsync(string text) => Task.Run(() =>
    {
        var list = new List<INPUT>();
        foreach (var ch in text.Replace("\r\n", "\n"))
        {
            if (ch == '\n')
            {
                list.Add(Key(0x0D, false));
                list.Add(Key(0x0D, true));
                continue;
            }
            // Unicode girişi klavye düzeninden bağımsızdır; Türkçe karakterler de doğru yazılır.
            foreach (var up in new[] { false, true })
            {
                list.Add(new INPUT
                {
                    type = INPUT_KEYBOARD,
                    U = new InputUnion { ki = new KEYBDINPUT { wScan = ch, dwFlags = KEYEVENTF_UNICODE | (up ? KEYEVENTF_KEYUP : 0) } },
                });
            }
        }
        Send(list);
    });

    public Task LaunchAsync(string path, string? args)
    {
        var psi = new ProcessStartInfo(Environment.ExpandEnvironmentVariables(path)) { UseShellExecute = true };
        if (!string.IsNullOrWhiteSpace(args)) psi.Arguments = args;
        var dir = Path.GetDirectoryName(psi.FileName);
        if (!string.IsNullOrEmpty(dir) && Directory.Exists(dir)) psi.WorkingDirectory = dir;
        Process.Start(psi)?.Dispose();
        return Task.CompletedTask;
    }

    public Task OpenUrlAsync(Uri url)
    {
        Process.Start(new ProcessStartInfo(url.ToString()) { UseShellExecute = true })?.Dispose();
        return Task.CompletedTask;
    }

    public Task MediaKeyAsync(MediaKey key)
    {
        ushort vk = key switch
        {
            MediaKey.Next => 0xB0,
            MediaKey.Previous => 0xB1,
            MediaKey.Stop => 0xB2,
            _ => 0xB3,
        };
        return SendKeysAsync(new KeyCombo([], vk, key.ToString()));
    }

    public Task<(int Level, bool Muted)> VolumeAsync(VolumeCommand cmd, int? value) => Task.Run(() => AudioEndpoint.Apply(cmd, value));

    public Task<string> SlideAsync(SlideCommand cmd) => Task.Run(async () =>
    {
        if (PowerPoint.TryRun(cmd)) return "PowerPoint";
        // PowerPoint yoksa ön plandaki pencereye (tarayıcıda slayt, PDF, Keynote web) tuş gönderilir.
        var combo = cmd switch
        {
            SlideCommand.Next => "Right",
            SlideCommand.Previous => "Left",
            SlideCommand.First => "Home",
            SlideCommand.Last => "End",
            SlideCommand.Start => "F5",
            SlideCommand.End => "Esc",
            _ => "B",
        };
        await SendKeysAsync(KeyCombo.Parse(combo));
        return "Ön plandaki pencere";
    });

    public Task<IReadOnlyList<WindowInfo>> ListWindowsAsync() => Task.Run(WindowHelper.List);
    public Task<string?> FocusWindowAsync(string query) => Task.Run(() => WindowHelper.Focus(query));
    public Task<IReadOnlyList<AppAudioInfo>> ListAppAudioAsync() => Task.Run(AudioEndpoint.ListApps);
    public Task<AppAudioInfo?> SetAppAudioAsync(string app, AppAudioCommand cmd, int? value) => Task.Run(() => AudioEndpoint.ApplyApp(app, cmd, value));
}

/// <summary>Windows'ta görünür pencereleri listeler ve süreç adı / başlığa göre öne getirir.</summary>
internal static class WindowHelper
{
    public static IReadOnlyList<WindowInfo> List()
    {
        var found = new List<(IntPtr hwnd, WindowInfo info)>();
        EnumAll(found);
        return found
            .GroupBy(x => (x.info.Process.ToLowerInvariant(), x.info.Title))
            .Select(g => g.First().info)
            .OrderBy(w => w.Process, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    public static string? Focus(string query)
    {
        var found = new List<(IntPtr hwnd, WindowInfo info)>();
        EnumAll(found);
        var q = query.Trim();
        // Önce tam süreç adı, sonra süreç adı içeren, en son pencere başlığı içeren eşleşir.
        var match = found.FirstOrDefault(x => x.info.Process.Equals(q, StringComparison.OrdinalIgnoreCase))
            is { hwnd: not 0 } exact ? exact
            : found.FirstOrDefault(x => x.info.Process.Contains(q, StringComparison.OrdinalIgnoreCase))
            is { hwnd: not 0 } byProc ? byProc
            : found.FirstOrDefault(x => x.info.Title.Contains(q, StringComparison.OrdinalIgnoreCase));
        if (match.hwnd == IntPtr.Zero) return null;
        if (IsIconic(match.hwnd)) ShowWindow(match.hwnd, SW_RESTORE);
        // Windows, arka plandaki sürecin (tepsideki StudioHub) pencere öne getirmesini engeller; yalnız görev çubuğu yanıp söner.
        // Son girdiyi üreten süreç bu kısıttan muaftır: hiçbir şey yapmayan boş bir fare girdisi yeterli.
        SendInput(1, [new INPUT { type = INPUT_MOUSE }], Marshal.SizeOf<INPUT>());
        if (!SetForegroundWindow(match.hwnd))
            throw new InvalidOperationException($"Windows pencereyi öne getirmeye izin vermedi: {match.info.Title}");
        return match.info.Title;
    }

    private static void EnumAll(List<(IntPtr hwnd, WindowInfo info)> list)
    {
        var selfPid = (uint)Environment.ProcessId;
        EnumWindows((hwnd, _) =>
        {
            if (!IsWindowVisible(hwnd)) return true;
            var len = GetWindowTextLengthW(hwnd);
            if (len <= 0) return true;
            var sb = new System.Text.StringBuilder(len + 1);
            GetWindowTextW(hwnd, sb, sb.Capacity);
            var title = sb.ToString().Trim();
            if (title.Length == 0) return true;
            GetWindowThreadProcessId(hwnd, out var pid);
            if (pid == 0 || pid == selfPid) return true;
            var procName = "";
            try
            {
                using var p = Process.GetProcessById((int)pid);
                procName = p.ProcessName;
            }
            catch
            {
                return true;
            }
            list.Add((hwnd, new WindowInfo(procName, title)));
            return true;
        }, IntPtr.Zero);
    }
}

/// <summary>Windows Core Audio ile varsayılan hoparlör ve uygulama bazlı ses düzeyleri (WASAPI).</summary>
internal static class AudioEndpoint
{
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    private class MMDeviceEnumeratorCom;

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDeviceEnumerator
    {
        [PreserveSig] int EnumAudioEndpoints(int dataFlow, int stateMask, out IntPtr devices);
        [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDevice
    {
        [PreserveSig] int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
    }

    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAudioEndpointVolume
    {
        [PreserveSig] int RegisterControlChangeNotify(IntPtr notify);
        [PreserveSig] int UnregisterControlChangeNotify(IntPtr notify);
        [PreserveSig] int GetChannelCount(out uint count);
        [PreserveSig] int SetMasterVolumeLevel(float levelDb, ref Guid ctx);
        [PreserveSig] int SetMasterVolumeLevelScalar(float level, ref Guid ctx);
        [PreserveSig] int GetMasterVolumeLevel(out float levelDb);
        [PreserveSig] int GetMasterVolumeLevelScalar(out float level);
        [PreserveSig] int SetChannelVolumeLevel(uint channel, float levelDb, ref Guid ctx);
        [PreserveSig] int SetChannelVolumeLevelScalar(uint channel, float level, ref Guid ctx);
        [PreserveSig] int GetChannelVolumeLevel(uint channel, out float levelDb);
        [PreserveSig] int GetChannelVolumeLevelScalar(uint channel, out float level);
        [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);
        [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }

    [ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAudioSessionManager2
    {
        [PreserveSig] int GetAudioSessionControl(IntPtr audioSessionGuid, uint streamFlags, out IntPtr sessionControl);
        [PreserveSig] int GetSimpleAudioVolume(IntPtr audioSessionGuid, uint streamFlags, out IntPtr audioVolume);
        [PreserveSig] int GetSessionEnumerator(out IAudioSessionEnumerator sessionEnum);
    }

    [ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAudioSessionEnumerator
    {
        [PreserveSig] int GetCount(out int sessionCount);
        [PreserveSig] int GetSession(int sessionCount, out IAudioSessionControl2 session);
    }

    [ComImport, Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAudioSessionControl2
    {
        [PreserveSig] int GetState(out int state);
        [PreserveSig] int GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string displayName);
        [PreserveSig] int SetDisplayName([MarshalAs(UnmanagedType.LPWStr)] string value, ref Guid eventContext);
        [PreserveSig] int GetIconPath([MarshalAs(UnmanagedType.LPWStr)] out string path);
        [PreserveSig] int SetIconPath([MarshalAs(UnmanagedType.LPWStr)] string value, ref Guid eventContext);
        [PreserveSig] int GetGroupingParam(out Guid groupingParam);
        [PreserveSig] int SetGroupingParam(ref Guid @override, ref Guid eventContext);
        [PreserveSig] int RegisterAudioSessionNotification(IntPtr newNotifications);
        [PreserveSig] int UnregisterAudioSessionNotification(IntPtr newNotifications);
        [PreserveSig] int GetSessionIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string id);
        [PreserveSig] int GetSessionInstanceIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string id);
        [PreserveSig] int GetProcessId(out uint pid);
        [PreserveSig] int IsSystemSoundsSession();
        [PreserveSig] int SetDuckingPreference([MarshalAs(UnmanagedType.Bool)] bool optOut);
    }

    [ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface ISimpleAudioVolume
    {
        [PreserveSig] int SetMasterVolume(float level, ref Guid eventContext);
        [PreserveSig] int GetMasterVolume(out float level);
        [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid eventContext);
        [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }

    private const int eRender = 0, eMultimedia = 1, CLSCTX_ALL = 23;
    private const int AudioSessionStateExpired = 2;

    public static (int Level, bool Muted) Apply(VolumeCommand cmd, int? value)
    {
        var enumerator = (IMMDeviceEnumerator)new MMDeviceEnumeratorCom();
        try
        {
            Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia, out var device));
            var iid = typeof(IAudioEndpointVolume).GUID;
            Marshal.ThrowExceptionForHR(device.Activate(ref iid, CLSCTX_ALL, IntPtr.Zero, out var o));
            var vol = (IAudioEndpointVolume)o;
            var ctx = Guid.Empty;
            vol.GetMasterVolumeLevelScalar(out var level);
            vol.GetMute(out var muted);
            var step = (value ?? 5) / 100f;
            switch (cmd)
            {
                case VolumeCommand.Set:
                    vol.SetMasterVolumeLevelScalar(Math.Clamp((value ?? 50) / 100f, 0, 1), ref ctx);
                    if (muted) vol.SetMute(false, ref ctx);
                    break;
                case VolumeCommand.Up:
                    vol.SetMasterVolumeLevelScalar(Math.Clamp(level + step, 0, 1), ref ctx);
                    if (muted) vol.SetMute(false, ref ctx);
                    break;
                case VolumeCommand.Down:
                    vol.SetMasterVolumeLevelScalar(Math.Clamp(level - step, 0, 1), ref ctx);
                    break;
                case VolumeCommand.Mute:
                    vol.SetMute(true, ref ctx);
                    break;
                case VolumeCommand.Unmute:
                    vol.SetMute(false, ref ctx);
                    break;
                case VolumeCommand.ToggleMute:
                    vol.SetMute(!muted, ref ctx);
                    break;
            }
            vol.GetMasterVolumeLevelScalar(out level);
            vol.GetMute(out muted);
            Marshal.ReleaseComObject(vol);
            Marshal.ReleaseComObject(device);
            return ((int)Math.Round(level * 100), muted);
        }
        finally
        {
            Marshal.ReleaseComObject(enumerator);
        }
    }

    public static IReadOnlyList<AppAudioInfo> ListApps()
    {
        var apps = new Dictionary<string, AppAudioInfo>(StringComparer.OrdinalIgnoreCase);
        ForEachSession((key, title, vol) =>
        {
            vol.GetMasterVolume(out var level);
            vol.GetMute(out var muted);
            if (!apps.ContainsKey(key))
                apps[key] = new AppAudioInfo(key, title, (int)Math.Round(level * 100), muted);
        });
        return apps.Values.OrderBy(a => a.Title, StringComparer.OrdinalIgnoreCase).ToList();
    }

    public static AppAudioInfo? ApplyApp(string app, AppAudioCommand cmd, int? value)
    {
        AppAudioInfo? updated = null;
        var ctx = Guid.Empty;
        var step = (value ?? 5) / 100f;
        ForEachSession((key, title, vol) =>
        {
            if (!key.Equals(app, StringComparison.OrdinalIgnoreCase) && !title.Equals(app, StringComparison.OrdinalIgnoreCase))
                return;
            vol.GetMasterVolume(out var level);
            vol.GetMute(out var muted);
            switch (cmd)
            {
                case AppAudioCommand.Set:
                    vol.SetMasterVolume(Math.Clamp((value ?? 50) / 100f, 0, 1), ref ctx);
                    if (muted) vol.SetMute(false, ref ctx);
                    break;
                case AppAudioCommand.Up:
                    vol.SetMasterVolume(Math.Clamp(level + step, 0, 1), ref ctx);
                    if (muted) vol.SetMute(false, ref ctx);
                    break;
                case AppAudioCommand.Down:
                    vol.SetMasterVolume(Math.Clamp(level - step, 0, 1), ref ctx);
                    break;
                case AppAudioCommand.Mute:
                    vol.SetMute(true, ref ctx);
                    break;
                case AppAudioCommand.Unmute:
                    vol.SetMute(false, ref ctx);
                    break;
                case AppAudioCommand.ToggleMute:
                    vol.SetMute(!muted, ref ctx);
                    break;
            }
            vol.GetMasterVolume(out level);
            vol.GetMute(out muted);
            updated = new AppAudioInfo(key, title, (int)Math.Round(level * 100), muted);
        });
        return updated;
    }

    private static void ForEachSession(Action<string, string, ISimpleAudioVolume> fn)
    {
        var enumerator = (IMMDeviceEnumerator)new MMDeviceEnumeratorCom();
        IMMDevice? device = null;
        IAudioSessionManager2? mgr = null;
        IAudioSessionEnumerator? sessions = null;
        try
        {
            Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia, out device));
            var iid = typeof(IAudioSessionManager2).GUID;
            Marshal.ThrowExceptionForHR(device.Activate(ref iid, CLSCTX_ALL, IntPtr.Zero, out var o));
            mgr = (IAudioSessionManager2)o;
            Marshal.ThrowExceptionForHR(mgr.GetSessionEnumerator(out sessions));
            sessions.GetCount(out var count);
            for (var i = 0; i < count; i++)
            {
                IAudioSessionControl2? ctrl = null;
                try
                {
                    if (sessions.GetSession(i, out ctrl) != 0 || ctrl == null) continue;
                    ctrl.GetState(out var state);
                    if (state == AudioSessionStateExpired) continue;
                    if (ctrl.IsSystemSoundsSession() == 0) continue;
                    ctrl.GetProcessId(out var pid);
                    if (pid == 0) continue;
                    string proc;
                    try
                    {
                        using var p = Process.GetProcessById((int)pid);
                        proc = p.ProcessName;
                    }
                    catch
                    {
                        continue;
                    }
                    ctrl.GetDisplayName(out var display);
                    var title = !string.IsNullOrWhiteSpace(display) && !display.StartsWith('@') ? display.Trim() : PrettyAppName(proc);
                    fn(proc, title, (ISimpleAudioVolume)ctrl);
                }
                finally
                {
                    if (ctrl != null && Marshal.IsComObject(ctrl)) Marshal.ReleaseComObject(ctrl);
                }
            }
        }
        finally
        {
            if (sessions != null) Marshal.ReleaseComObject(sessions);
            if (mgr != null) Marshal.ReleaseComObject(mgr);
            if (device != null) Marshal.ReleaseComObject(device);
            Marshal.ReleaseComObject(enumerator);
        }
    }

    private static string PrettyAppName(string proc) => proc.ToLowerInvariant() switch
    {
        "chrome" => "Chrome",
        "msedge" => "Edge",
        "firefox" => "Firefox",
        "spotify" => "Spotify",
        "discord" => "Discord",
        "obs64" => "OBS Studio",
        "vlc" => "VLC",
        "unity" => "Unity",
        "code" => "VS Code",
        "powerpnt" => "PowerPoint",
        _ => proc.Length > 0 ? char.ToUpperInvariant(proc[0]) + proc[1..] : proc,
    };
}

/// <summary>Açık PowerPoint gösterisini COM ile yönetir; böylece pencere odakta olmasa da çalışır.</summary>
internal static class PowerPoint
{
    private const int ppSlideShowRunning = 1, ppSlideShowBlackScreen = 3;

    public static bool TryRun(SlideCommand cmd)
    {
        object? app = null;
        try
        {
            CLSIDFromProgID("PowerPoint.Application", out var clsid);
            GetActiveObject(ref clsid, IntPtr.Zero, out app);
        }
        catch
        {
            return false; // PowerPoint kurulu değil ya da açık değil
        }
        try
        {
            dynamic ppt = app;
            if (cmd == SlideCommand.Start)
            {
                if (ppt.Presentations.Count == 0) return false;
                if (ppt.SlideShowWindows.Count == 0) ppt.ActivePresentation.SlideShowSettings.Run();
                return true;
            }
            if (ppt.SlideShowWindows.Count == 0) return false;
            dynamic view = ppt.SlideShowWindows.Item(1).View;
            switch (cmd)
            {
                case SlideCommand.Next: view.Next(); break;
                case SlideCommand.Previous: view.Previous(); break;
                case SlideCommand.First: view.First(); break;
                case SlideCommand.Last: view.Last(); break;
                case SlideCommand.End: view.Exit(); break;
                case SlideCommand.Black:
                    view.State = (int)view.State == ppSlideShowBlackScreen ? ppSlideShowRunning : ppSlideShowBlackScreen;
                    break;
            }
            return true;
        }
        catch
        {
            return false;
        }
        finally
        {
            if (app != null && Marshal.IsComObject(app)) Marshal.ReleaseComObject(app);
        }
    }
}

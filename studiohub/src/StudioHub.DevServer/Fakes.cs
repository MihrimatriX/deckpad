using StudioHub.Core;
using StudioHub.Core.Helper;
using StudioHub.Core.Obs;
using StudioHub.Core.Server;

namespace StudioHub.Dev;

/// <summary>Windows dışında geliştirme ve test için sahte platform. Her çağrıyı kaydeder.</summary>
public sealed class FakePc : IPcPlatform
{
    public List<string> Calls { get; } = [];
    private int _level = 40;
    private bool _muted;

    private void Log(string s)
    {
        lock (Calls) Calls.Add(s);
        Console.WriteLine("[pc] " + s);
    }

    public Task SendKeysAsync(KeyCombo combo)
    {
        Log($"keys {combo.Display} mods={string.Join(",", combo.Modifiers.Select(m => m.ToString("X2")))} key={combo.Key:X2}");
        return Task.CompletedTask;
    }

    public Task TypeTextAsync(string text) { Log("text " + text); return Task.CompletedTask; }
    public Task LaunchAsync(string path, string? args) { Log($"launch {path} {args}".Trim()); return Task.CompletedTask; }
    public Task OpenUrlAsync(Uri url) { Log("url " + url); return Task.CompletedTask; }
    public Task MediaKeyAsync(MediaKey key) { Log("media " + key); return Task.CompletedTask; }

    public Task<(int Level, bool Muted)> VolumeAsync(VolumeCommand cmd, int? value)
    {
        switch (cmd)
        {
            case VolumeCommand.Set: _level = value ?? _level; break;
            case VolumeCommand.Up: _level = Math.Min(100, _level + (value ?? 5)); break;
            case VolumeCommand.Down: _level = Math.Max(0, _level - (value ?? 5)); break;
            case VolumeCommand.Mute: _muted = true; break;
            case VolumeCommand.Unmute: _muted = false; break;
            case VolumeCommand.ToggleMute: _muted = !_muted; break;
        }
        Log($"volume {cmd} {value} -> {_level} muted={_muted}");
        return Task.FromResult((_level, _muted));
    }

    public List<WindowInfo> Windows { get; } =
    [
        new("POWERPNT", "Oyun Tasarımı Ders 4 - PowerPoint"),
        new("Unity", "DeckPadDemo - Unity 6"),
        new("chrome", "YouTube Studio - Google Chrome"),
    ];

    public Dictionary<string, AppAudioInfo> Apps { get; } = new(StringComparer.OrdinalIgnoreCase)
    {
        ["Spotify"] = new("Spotify", "Spotify", 65, false),
        ["Discord"] = new("Discord", "Discord", 80, false),
        ["chrome"] = new("chrome", "Chrome", 100, false),
    };

    public void SetVolumeExternal(int level, bool muted)
    {
        _level = level;
        _muted = muted;
    }

    public Task<string> SlideAsync(SlideCommand cmd) { Log("slide " + cmd); return Task.FromResult("Ön plandaki pencere"); }

    public Task<IReadOnlyList<WindowInfo>> ListWindowsAsync() => Task.FromResult<IReadOnlyList<WindowInfo>>(Windows.ToList());

    public Task<string?> FocusWindowAsync(string query)
    {
        var w = Windows.FirstOrDefault(x => x.Process.Contains(query, StringComparison.OrdinalIgnoreCase) || x.Title.Contains(query, StringComparison.OrdinalIgnoreCase));
        Log($"focus {query} -> {w?.Title ?? "(yok)"}");
        return Task.FromResult(w?.Title);
    }

    public Task<IReadOnlyList<AppAudioInfo>> ListAppAudioAsync() => Task.FromResult<IReadOnlyList<AppAudioInfo>>(Apps.Values.ToList());

    public Task<AppAudioInfo?> SetAppAudioAsync(string app, AppAudioCommand cmd, int? value)
    {
        if (!Apps.TryGetValue(app, out var cur)) return Task.FromResult<AppAudioInfo?>(null);
        var level = cur.Level;
        var muted = cur.Muted;
        switch (cmd)
        {
            case AppAudioCommand.Set: level = Math.Clamp(value ?? 50, 0, 100); muted = false; break;
            case AppAudioCommand.Up: level = Math.Min(100, level + (value ?? 5)); muted = false; break;
            case AppAudioCommand.Down: level = Math.Max(0, level - (value ?? 5)); break;
            case AppAudioCommand.Mute: muted = true; break;
            case AppAudioCommand.Unmute: muted = false; break;
            case AppAudioCommand.ToggleMute: muted = !muted; break;
        }
        var next = cur with { Level = level, Muted = muted };
        Apps[app] = next;
        Log($"appAudio {app} {cmd} {value} -> {level} muted={muted}");
        return Task.FromResult<AppAudioInfo?>(next);
    }
}

public sealed class FakePlatform : IHubPlatform
{
    public bool ObsRunning { get; set; }
    public List<ElevatedRequest> Elevated { get; } = [];
    public string OsName => "Linux (geliştirme)";
    public bool IsObsRunning() => ObsRunning;
    public bool CanLaunchObs => true;
    public Task LaunchObsAsync() { Console.WriteLine("[platform] OBS başlatılıyor"); return Task.CompletedTask; }
    public bool Firewall { get; set; }
    public bool FirewallConfigured(HubSettings s) => Firewall;

    public Task<IReadOnlyList<SetupStep>> RunElevatedAsync(ElevatedRequest req)
    {
        Elevated.Add(req);
        Firewall = true;
        return Task.FromResult<IReadOnlyList<SetupStep>>([new("firewall", "Güvenlik duvarı", true, "İzinler eklendi")]);
    }

    public bool Autostart { get; set; }
    public void OpenPanelWindow() => Console.WriteLine("[platform] DeckPad penceresi açılıyor");
    public void OpenExternal(string url) => Console.WriteLine("[platform] tarayıcı: " + url);
}

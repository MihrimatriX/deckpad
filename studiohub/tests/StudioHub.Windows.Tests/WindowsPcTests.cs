using System.Diagnostics;
using System.Runtime.InteropServices;
using StudioHub.Core.Helper;
using StudioHub.Platform;

namespace StudioHub.Windows.Tests;

/// <summary>Sahte platformla sınanamayan Windows çağrıları (pencere odaklama, tuş gönderme, Core Audio).</summary>
public sealed class WindowsPcTests
{
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);

    /// <summary>Kendi penceresi olan küçük bir süreç; yazılan satırı dosyaya kaydeder.</summary>
    private static Process OpenWindow(string title, string output)
    {
        var script = "Add-Type -AssemblyName System.Windows.Forms;"
            + $"$f=New-Object Windows.Forms.Form;$f.Text='{title}';"
            + "$t=New-Object Windows.Forms.TextBox;$f.Controls.Add($t);"
            + $"$t.Add_TextChanged({{[IO.File]::WriteAllText('{output}',$t.Text)}});"
            + "$f.Add_Activated({$t.Focus()});[Windows.Forms.Application]::Run($f)";
        var psi = new ProcessStartInfo("powershell.exe") { UseShellExecute = false, CreateNoWindow = true };
        foreach (var a in new[] { "-NoProfile", "-STA", "-Command", script }) psi.ArgumentList.Add(a);
        return Process.Start(psi)!;
    }

    private static async Task<bool> Until(Func<Task<bool>> cond, int seconds = 30)
    {
        for (var i = 0; i < seconds * 5; i++)
        {
            if (await cond()) return true;
            await Task.Delay(200);
        }
        return false;
    }

    [Fact]
    public async Task FocusBringsBackgroundWindowForwardAndTypesIntoIt()
    {
        var pc = new WindowsPc();
        var tag = Guid.NewGuid().ToString("N")[..8];
        var fileA = Path.Combine(Path.GetTempPath(), $"dp-a-{tag}.txt");
        var fileB = Path.Combine(Path.GetTempPath(), $"dp-b-{tag}.txt");
        using var a = OpenWindow($"DeckPad A {tag}", fileA);
        using var b = OpenWindow($"DeckPad B {tag}", fileB);
        try
        {
            Assert.True(await Until(async () => (await pc.ListWindowsAsync()).Count(w => w.Title.EndsWith(tag)) == 2), "Pencereler listelenmedi");
            // İki yönde de: en az birinde hedef pencere arkadadır.
            foreach (var (p, name) in new[] { (a, "A"), (b, "B"), (a, "A") })
            {
                Assert.Equal($"DeckPad {name} {tag}", await pc.FocusWindowAsync($"DeckPad {name} {tag}"));
                Assert.True(await Until(() =>
                {
                    GetWindowThreadProcessId(GetForegroundWindow(), out var pid);
                    return Task.FromResult(pid == p.Id);
                }, 5), $"{name} öne gelmedi");
            }
            await Task.Delay(500);
            await pc.TypeTextAsync("Şığ öçü");
            Assert.True(await Until(() => Task.FromResult(File.Exists(fileA) && File.ReadAllText(fileA) == "Şığ öçü"), 5), "Metin öndeki pencereye yazılmadı");
            Assert.False(File.Exists(fileB));
        }
        finally
        {
            a.Kill();
            b.Kill();
        }
    }

    [Fact]
    public async Task UnknownWindowReturnsNull() => Assert.Null(await new WindowsPc().FocusWindowAsync("yok-" + Guid.NewGuid()));

    /// <summary>CI makinesinde ses aygıtı olmayabilir: o zaman anlaşılır bir COM hatası gelmeli, süreç çökmemeli.</summary>
    [Fact]
    public async Task AudioWorksOrFailsCleanly()
    {
        var pc = new WindowsPc();
        try
        {
            var (level, _) = await pc.VolumeAsync(VolumeCommand.Get, null);
            Assert.InRange(level, 0, 100);
            Assert.All(await pc.ListAppAudioAsync(), x => Assert.InRange(x.Level, 0, 100));
        }
        catch (COMException e)
        {
            Assert.Equal(unchecked((int)0x80070490), e.HResult); // ERROR_NOT_FOUND: varsayılan ses aygıtı yok
        }
    }
}

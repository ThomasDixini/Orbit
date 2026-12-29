namespace Orbit.Api.Tests.Infrastructure;

/// <summary>
/// A small program in the place of Claude Code: it notes how it was called and prints back what it is sent, so a
/// spec chooses the answer through the material. It can also hang.
/// </summary>
internal sealed class FakeClaudeProgram : IDisposable
{
    private readonly DirectoryInfo _folder = Directory.CreateTempSubdirectory("orbit-claude-");

    public FakeClaudeProgram(bool hangs = false)
    {
        Path = System.IO.Path.Combine(_folder.FullName, OperatingSystem.IsWindows() ? "claude.cmd" : "claude");
        File.WriteAllText(Path, OperatingSystem.IsWindows() ? WindowsScript(hangs) : UnixScript(hangs));
        if (!OperatingSystem.IsWindows())
        {
            File.SetUnixFileMode(Path, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
        }
    }

    public string Path { get; }

    /// <summary>The arguments it got and, in brackets, what CLAUDECODE held.</summary>
    public string Call => File.ReadAllText($"{Path}.call");

    /// <summary>The folder it ran in.</summary>
    public string Folder => File.ReadAllText($"{Path}.folder").Trim();

    public void Dispose() => _folder.Delete(recursive: true);

    private static string WindowsScript(bool hangs) =>
        "@echo off\r\n>\"%~f0.call\" echo %* [%CLAUDECODE%]\r\n>\"%~f0.folder\" cd\r\n"
        + (hangs ? "ping -n 30 127.0.0.1 >nul\r\n" : "findstr \"^\"\r\n");

    private static string UnixScript(bool hangs) =>
        "#!/bin/sh\necho \"$* [$CLAUDECODE]\" > \"$0.call\"\npwd > \"$0.folder\"\n" + (hangs ? "sleep 30\n" : "cat\n");
}

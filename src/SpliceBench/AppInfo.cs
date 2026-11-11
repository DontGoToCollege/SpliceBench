namespace SpliceBench;

/// <summary>Everything about this app that the shell needs to know. The rest of the shell is generic.</summary>
static class AppInfo
{
    public const string Name = "Splice Bench";
    /// <summary>Data folder beside the exe.</summary>
    public const string DataFolder = "SpliceBench-Data";
    /// <summary>Folder under %LOCALAPPDATA%, used only when the exe's own folder is read-only.</summary>
    public const string FallbackFolder = "SpliceBench";
    /// <summary>Private virtual host the embedded web app is served from. Nothing ever leaves the machine.</summary>
    public const string Host = "app.splicebench.portable";
    public const string Background = "#0e1116";
    public const string Text = "#dbe1ec";
}

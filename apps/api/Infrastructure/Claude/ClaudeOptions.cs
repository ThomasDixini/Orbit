namespace Orbit.Api.Infrastructure.Claude;

/// <summary>Which Claude Code to run, with which model, and how long to wait for its answer.</summary>
public sealed record ClaudeOptions(string Command, string Model, TimeSpan Timeout)
{
    public const string CommandKey = "Claude:Command";
    public const string ModelKey = "Claude:Model";
    public const string TimeoutSecondsKey = "Claude:TimeoutSeconds";
    private const string DefaultCommand = "claude";
    private const string DefaultModel = "claude-opus-5-6";
    private const int DefaultTimeoutSeconds = 180;

    /// <summary>Reads the options; without any, runs the <c>claude</c> found in the PATH.</summary>
    /// <example><code>var options = ClaudeOptions.FromConfiguration(configuration);</code></example>
    public static ClaudeOptions FromConfiguration(IConfiguration configuration) => new(
        configuration.GetValue(CommandKey, DefaultCommand)!,
        configuration.GetValue(ModelKey, DefaultModel)!,
        TimeSpan.FromSeconds(configuration.GetValue(TimeoutSecondsKey, DefaultTimeoutSeconds)));
}

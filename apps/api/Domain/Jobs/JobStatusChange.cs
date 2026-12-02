namespace Orbit.Api.Domain.Jobs;

/// <summary>A job reaching a status on a day the user chose.</summary>
/// <example><code>new JobStatusChange(JobStatus.Applied, new DateOnly(2026, 11, 3));</code></example>
public sealed record JobStatusChange(JobStatus Status, DateOnly On);

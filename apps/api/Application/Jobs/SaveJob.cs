using Orbit.Api.Domain;
using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Application.Jobs;

/// <summary>A skill a job asks for, as typed.</summary>
public sealed record RequirementInput(string Name, RequirementLevel Level);

public sealed record SaveJobCommand(
    string Id, string Title, string Company, JobSource Source, WorkMode WorkMode,
    string? Url, string? Notes, IReadOnlyList<RequirementInput> Requirements,
    JobStatus InitialStatus, DateOnly On);

/// <summary>Creates a job or edits an existing one; saving the same create twice leaves one unchanged job.</summary>
public sealed class SaveJob(IJobApplicationRepository jobs, TimeProvider clock)
{
    /// <summary>
    /// Creates the job when the id is new, starting its history with the initial status on the given day;
    /// otherwise edits its details and ignores the initial status and day, so a retried create is harmless.
    /// </summary>
    /// <example><code>await saveJob.ExecuteAsync(new SaveJobCommand("j1", "Dev", "Acme", JobSource.Gupy, WorkMode.Remote, null, null, [], JobStatus.Saved, day), ct);</code></example>
    public async Task<JobApplication> ExecuteAsync(SaveJobCommand command, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var stored = await jobs.FindAsync(EntityId.Require(command.Id, "job id"), cancellationToken);
        var details = BuildDetails(command);
        var job = stored is null
            ? JobApplication.Create(command.Id, details, command.InitialStatus, command.On, now)
            : stored.Edited(details, now);
        await jobs.SaveAsync(job, cancellationToken);
        return job;
    }

    private static JobDetails BuildDetails(SaveJobCommand command)
    {
        var requirements = command.Requirements
            .Select(input => SkillRequirement.Create(input.Name, input.Level))
            .ToArray();
        return JobDetails.Create(
            command.Title, command.Company, command.Source, command.WorkMode,
            command.Url, command.Notes, requirements);
    }
}

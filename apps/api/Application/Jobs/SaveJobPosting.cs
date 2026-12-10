using Orbit.Api.Domain;
using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Application.Jobs;

/// <summary>The pay a posting states, as typed.</summary>
public sealed record SalaryInput(int Min, int Max, string Currency, PayPeriod Period);

/// <summary>The posting's own facts, beside the details every tracked job has.</summary>
public sealed record PostingProfileInput(Seniority Seniority, string Country, string Language, SalaryInput? Salary);

public sealed record SaveJobPostingCommand(
    string Id, string Title, string Company, JobSource Source, WorkMode WorkMode,
    string? Url, string? Summary, IReadOnlyList<RequirementInput> Requirements,
    PostingProfileInput Profile, DateOnly SeenOn);

/// <summary>
/// Records a posting seen on the market, or updates one seen before; saving the same posting twice is
/// harmless, so an agent can retry.
/// </summary>
public sealed class SaveJobPosting(IJobPostingRepository postings, TimeProvider clock)
{
    /// <summary>
    /// Creates the posting when the id is new; otherwise edits it and keeps the day it was first seen, so a
    /// posting seen again on a later scan is counted once.
    /// </summary>
    /// <example><code>await saveJobPosting.ExecuteAsync(command, ct);</code></example>
    public async Task<JobPosting> ExecuteAsync(SaveJobPostingCommand command, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var stored = await postings.FindAsync(EntityId.Require(command.Id, "job posting id"), cancellationToken);
        var details = BuildDetails(command);
        var profile = BuildProfile(command.Profile);
        var posting = stored is null
            ? JobPosting.Create(command.Id, details, profile, command.SeenOn, now)
            : stored.Edited(details, profile, now);
        await postings.SaveAsync(posting, cancellationToken);
        return posting;
    }

    private static JobDetails BuildDetails(SaveJobPostingCommand command)
    {
        var requirements = command.Requirements
            .Select(input => SkillRequirement.Create(input.Name, input.Level))
            .ToArray();
        return JobDetails.Create(
            command.Title, command.Company, command.Source, command.WorkMode,
            command.Url, command.Summary, requirements);
    }

    private static PostingProfile BuildProfile(PostingProfileInput input)
    {
        var salary = input.Salary is null
            ? null
            : SalaryRange.Create(input.Salary.Min, input.Salary.Max, input.Salary.Currency, input.Salary.Period);
        return PostingProfile.Create(input.Seniority, input.Country, input.Language, salary);
    }
}

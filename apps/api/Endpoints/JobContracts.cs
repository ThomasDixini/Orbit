using Orbit.Api.Application.Jobs;
using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Endpoints;

/// <summary>A skill a job asks for, in request and response bodies.</summary>
public sealed record RequirementBody(string Name, RequirementLevel Level)
{
    public RequirementInput ToInput() => new(Name, Level);

    public static RequirementBody From(SkillRequirement requirement) => new(requirement.Name, requirement.Level);
}

/// <summary>A job reaching a status on a day, in response bodies.</summary>
public sealed record StatusChangeBody(JobStatus Status, DateOnly On)
{
    public static StatusChangeBody From(JobStatusChange change) => new(change.Status, change.On);
}

/// <summary>
/// Body of <c>PUT /jobs/{id}</c>; the id comes from the route. Url and Notes default to null so a client
/// may leave them out: required constructor parameters are enforced, and a missing key used to answer 400.
/// </summary>
public sealed record SaveJobRequest(
    string Title, string Company, JobSource Source, WorkMode WorkMode,
    IReadOnlyList<RequirementBody> Requirements, JobStatus InitialStatus, DateOnly On,
    string? Url = null, string? Notes = null)
{
    public SaveJobCommand ToCommand(string id) => new(
        id, Title, Company, Source, WorkMode, Url, Notes,
        Requirements.Select(requirement => requirement.ToInput()).ToArray(), InitialStatus, On);
}

/// <summary>Body of <c>POST /jobs/{id}/moves</c>.</summary>
public sealed record MoveJobRequest(JobStatus Status, DateOnly On)
{
    public MoveJobCommand ToCommand(string id) => new(id, Status, On);
}

public sealed record JobResponse(
    string Id, string Title, string Company, JobSource Source, WorkMode WorkMode,
    string? Url, string Notes, IReadOnlyList<RequirementBody> Requirements,
    JobStatus Status, IReadOnlyList<StatusChangeBody> StatusChanges,
    DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt)
{
    public static JobResponse From(JobApplication job) => new(
        job.Id, job.Details.Title, job.Details.Company, job.Details.Source, job.Details.WorkMode,
        job.Details.Url, job.Details.Notes,
        job.Details.Requirements.Select(RequirementBody.From).ToArray(),
        job.Status, job.StatusChanges.Select(StatusChangeBody.From).ToArray(),
        job.CreatedAt, job.UpdatedAt);
}

/// <summary>Body of <c>PUT /owned-skills</c>.</summary>
public sealed record AddOwnedSkillRequest(string Name);

public sealed record OwnedSkillResponse(string Name, string Key)
{
    public static OwnedSkillResponse From(OwnedSkill skill) => new(skill.Name, skill.Key);
}

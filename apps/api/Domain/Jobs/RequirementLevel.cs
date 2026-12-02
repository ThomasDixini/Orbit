namespace Orbit.Api.Domain.Jobs;

/// <summary>How much a job needs a skill.</summary>
public enum RequirementLevel
{
    /// <summary>The job cannot be done without it.</summary>
    Required,

    /// <summary>A plus, not a must.</summary>
    Desired,
}

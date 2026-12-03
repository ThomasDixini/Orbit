namespace Orbit.Api.Domain.Jobs;

/// <summary>Where the work is done.</summary>
public enum WorkMode
{
    /// <summary>Fully remote.</summary>
    Remote,

    /// <summary>Part remote, part at the office.</summary>
    Hybrid,

    /// <summary>Always at the office.</summary>
    OnSite,
}

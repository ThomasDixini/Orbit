namespace Orbit.Api.Domain.Jobs;

/// <summary>Where the user found a job.</summary>
public enum JobSource
{
    /// <summary>LinkedIn.</summary>
    LinkedIn,

    /// <summary>Gupy.</summary>
    Gupy,

    /// <summary>Indeed.</summary>
    Indeed,

    /// <summary>Glassdoor.</summary>
    Glassdoor,

    /// <summary>Someone recommended the job.</summary>
    Referral,

    /// <summary>The careers page of the company itself.</summary>
    CompanySite,

    /// <summary>Any other place.</summary>
    Other,
}

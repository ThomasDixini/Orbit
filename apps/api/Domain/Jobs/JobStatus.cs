namespace Orbit.Api.Domain.Jobs;

/// <summary>Where a job application stands.</summary>
public enum JobStatus
{
    /// <summary>Found and kept for later; no application sent yet.</summary>
    Saved,

    /// <summary>The application was sent.</summary>
    Applied,

    /// <summary>The company is reviewing the application.</summary>
    InReview,

    /// <summary>At least one interview was scheduled or done.</summary>
    Interview,

    /// <summary>The company made an offer.</summary>
    Offer,

    /// <summary>The application was turned down or dropped.</summary>
    Rejected,
}

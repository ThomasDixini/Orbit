namespace Orbit.Api.Domain.Jobs;

/// <summary>The career level a job posting asks for.</summary>
public enum Seniority
{
    /// <summary>The posting does not say.</summary>
    Unspecified,

    /// <summary>Internship.</summary>
    Intern,

    /// <summary>Junior.</summary>
    Junior,

    /// <summary>Mid level ("pleno").</summary>
    Mid,

    /// <summary>Senior.</summary>
    Senior,

    /// <summary>Lead, staff, principal or specialist: above senior.</summary>
    Lead,
}

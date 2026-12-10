using Orbit.Api.Application.Jobs;
using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Endpoints;

/// <summary>The pay a posting states, in request and response bodies.</summary>
public sealed record SalaryBody(int Min, int Max, string Currency, PayPeriod Period)
{
    public SalaryInput ToInput() => new(Min, Max, Currency, Period);

    public static SalaryBody? From(SalaryRange? salary) =>
        salary is null ? null : new SalaryBody(salary.Min, salary.Max, salary.Currency, salary.Period);
}

/// <summary>
/// Body of <c>PUT /job-postings/{id}</c>; the id comes from the route. Url, Summary and Salary may be left
/// out; Seniority defaults to Unspecified for a posting that does not say.
/// </summary>
public sealed record SaveJobPostingRequest(
    string Title, string Company, JobSource Source, WorkMode WorkMode, string Country, string Language,
    IReadOnlyList<RequirementBody> Requirements, DateOnly SeenOn,
    Seniority Seniority = Seniority.Unspecified, string? Url = null, string? Summary = null,
    SalaryBody? Salary = null)
{
    public SaveJobPostingCommand ToCommand(string id) => new(
        id, Title, Company, Source, WorkMode, Url, Summary,
        Requirements.Select(requirement => requirement.ToInput()).ToArray(),
        new PostingProfileInput(Seniority, Country, Language, Salary?.ToInput()), SeenOn);
}

public sealed record JobPostingResponse(
    string Id, string Title, string Company, JobSource Source, WorkMode WorkMode, Seniority Seniority,
    string Country, string Language, string? Url, string Summary, SalaryBody? Salary,
    IReadOnlyList<RequirementBody> Requirements, DateOnly SeenOn, string DuplicateKey,
    DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt)
{
    public static JobPostingResponse From(JobPosting posting) => new(
        posting.Id, posting.Details.Title, posting.Details.Company, posting.Details.Source,
        posting.Details.WorkMode, posting.Profile.Seniority, posting.Profile.Country, posting.Profile.Language,
        posting.Details.Url, posting.Details.Notes, SalaryBody.From(posting.Profile.Salary),
        posting.Details.Requirements.Select(RequirementBody.From).ToArray(), posting.SeenOn,
        posting.DuplicateKey, posting.CreatedAt, posting.UpdatedAt);
}

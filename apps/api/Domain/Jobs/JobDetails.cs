namespace Orbit.Api.Domain.Jobs;

/// <summary>What the user types about a job: who, where, how and what it asks for.</summary>
public sealed class JobDetails
{
    public const int MaxTitleLength = 80;
    public const int MaxCompanyLength = 80;
    public const int MaxUrlLength = 500;
    public const int MaxNotesLength = 4000;
    public const int MaxRequirements = 30;

    public string Title { get; }
    public string Company { get; }
    public JobSource Source { get; }
    public WorkMode WorkMode { get; }
    public string? Url { get; }
    public string Notes { get; }
    public IReadOnlyList<SkillRequirement> Requirements { get; }

    private JobDetails(
        string title, string company, JobSource source, WorkMode workMode,
        string? url, string notes, IReadOnlyList<SkillRequirement> requirements)
    {
        Title = title;
        Company = company;
        Source = source;
        WorkMode = workMode;
        Url = url;
        Notes = notes;
        Requirements = requirements;
    }

    /// <summary>
    /// Builds valid details: trimmed title and company, a defined source and work mode, an optional
    /// http(s) link, notes kept as typed and at most 30 requirements with no skill repeated.
    /// </summary>
    /// <example><code>JobDetails.Create("Dev", "Acme", JobSource.Gupy, WorkMode.Remote, null, null, []).Notes; // ""</code></example>
    public static JobDetails Create(
        string title, string company, JobSource source, WorkMode workMode,
        string? url, string? notes, IReadOnlyList<SkillRequirement> requirements)
    {
        return new JobDetails(
            RequiredText.Require(title, MaxTitleLength, "job title"),
            RequiredText.Require(company, MaxCompanyLength, "job company"),
            RequireSource(source),
            RequireWorkMode(workMode),
            RequireUrl(url),
            RequireNotes(notes),
            RequireRequirements(requirements));
    }

    /// <summary>
    /// Rebuilds stored details as they were saved, without today's rules, so a stricter rule never makes
    /// an old job unreadable.
    /// </summary>
    /// <example><code>JobDetails.Restore("Dev", "Acme", JobSource.Gupy, WorkMode.Remote, null, "", []);</code></example>
    internal static JobDetails Restore(
        string title, string company, JobSource source, WorkMode workMode,
        string? url, string notes, IReadOnlyList<SkillRequirement> requirements) =>
        new(title, company, source, workMode, url, notes, requirements);

    private static JobSource RequireSource(JobSource source)
    {
        if (Enum.IsDefined(source)) return source;
        throw new DomainRuleException(
            $"Expected a job source of LinkedIn, Gupy, Indeed, Glassdoor, Referral, CompanySite or Other, received {(int)source}");
    }

    private static WorkMode RequireWorkMode(WorkMode workMode)
    {
        if (Enum.IsDefined(workMode)) return workMode;
        throw new DomainRuleException($"Expected a work mode of Remote, Hybrid or OnSite, received {(int)workMode}");
    }

    private static string? RequireUrl(string? url)
    {
        var trimmed = url?.Trim();
        if (string.IsNullOrEmpty(trimmed)) return null;
        if (trimmed.Length <= MaxUrlLength && IsWebAddress(trimmed)) return trimmed;
        throw new DomainRuleException(
            $"Expected the job link to be an absolute http or https address of at most {MaxUrlLength} characters, received {ReceivedValue.Quote(trimmed)}");
    }

    private static bool IsWebAddress(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri)
        && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);

    private static string RequireNotes(string? notes)
    {
        if (notes is null) return "";
        if (notes.Length <= MaxNotesLength) return notes;
        throw new DomainRuleException(
            $"Expected the job notes to have at most {MaxNotesLength} characters, received {notes.Length} characters");
    }

    private static IReadOnlyList<SkillRequirement> RequireRequirements(IReadOnlyList<SkillRequirement> requirements)
    {
        if (requirements.Count > MaxRequirements)
        {
            throw new DomainRuleException(
                $"Expected at most {MaxRequirements} job requirements, received {requirements.Count}");
        }
        RequireDistinctKeys(requirements);
        return requirements.ToArray();
    }

    private static void RequireDistinctKeys(IReadOnlyList<SkillRequirement> requirements)
    {
        var seen = new HashSet<string>();
        foreach (var requirement in requirements)
        {
            if (seen.Add(requirement.Key)) continue;
            throw new DomainRuleException(
                $"Expected each job requirement to name a different skill, received {ReceivedValue.Quote(requirement.Name)} more than once");
        }
    }
}

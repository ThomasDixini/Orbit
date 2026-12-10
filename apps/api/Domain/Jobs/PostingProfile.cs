using System.Text.RegularExpressions;

namespace Orbit.Api.Domain.Jobs;

/// <summary>
/// What a job posting says beyond the details every tracked job has: the level, the country it hires in,
/// the language it is written in and the pay, when stated. It is what lets the market be split into
/// Brazil and abroad, or junior and senior.
/// </summary>
public sealed partial class PostingProfile
{
    public Seniority Seniority { get; }

    /// <summary>ISO 3166-1 alpha-2 code in upper case, such as "BR".</summary>
    public string Country { get; }

    /// <summary>ISO 639-1 code in lower case, such as "pt".</summary>
    public string Language { get; }

    /// <summary>The pay the posting states; null when it states none.</summary>
    public SalaryRange? Salary { get; }

    private PostingProfile(Seniority seniority, string country, string language, SalaryRange? salary)
    {
        Seniority = seniority;
        Country = country;
        Language = language;
        Salary = salary;
    }

    /// <summary>
    /// Builds a profile with a defined seniority, a two-letter country and a two-letter language; the codes
    /// are trimmed and their case fixed.
    /// </summary>
    /// <example><code>PostingProfile.Create(Seniority.Mid, "br", "PT", null).Country; // "BR"</code></example>
    public static PostingProfile Create(Seniority seniority, string country, string language, SalaryRange? salary)
    {
        return new PostingProfile(
            RequireSeniority(seniority), RequireCountry(country), RequireLanguage(language), salary);
    }

    /// <summary>Rebuilds a stored profile as it was saved, without today's rules.</summary>
    /// <example><code>PostingProfile.Restore(Seniority.Mid, "BR", "pt", null);</code></example>
    internal static PostingProfile Restore(Seniority seniority, string country, string language, SalaryRange? salary) =>
        new(seniority, country, language, salary);

    private static Seniority RequireSeniority(Seniority seniority)
    {
        if (Enum.IsDefined(seniority)) return seniority;
        throw new DomainRuleException(
            $"Expected a seniority of Unspecified, Intern, Junior, Mid, Senior or Lead, received {(int)seniority}");
    }

    private static string RequireCountry(string country)
    {
        var code = country.Trim().ToUpperInvariant();
        if (TwoLetters().IsMatch(code)) return code;
        throw new DomainRuleException(
            $"Expected a two-letter ISO 3166 country code such as BR or US, received {ReceivedValue.Quote(country)}");
    }

    private static string RequireLanguage(string language)
    {
        var code = language.Trim().ToLowerInvariant();
        if (TwoLowerCaseLetters().IsMatch(code)) return code;
        throw new DomainRuleException(
            $"Expected a two-letter ISO 639-1 language code such as pt or en, received {ReceivedValue.Quote(language)}");
    }

    [GeneratedRegex(@"^[A-Z]{2}\z")]
    private static partial Regex TwoLetters();

    [GeneratedRegex(@"^[a-z]{2}\z")]
    private static partial Regex TwoLowerCaseLetters();
}

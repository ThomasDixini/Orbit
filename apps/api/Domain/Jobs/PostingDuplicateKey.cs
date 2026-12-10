using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Orbit.Api.Domain.Jobs;

/// <summary>
/// The key that tells the same job published on two sites apart from two different jobs: the company and
/// the title, without case, accents or punctuation. Market counts use one posting per key, so a job seen on
/// LinkedIn and on the company's careers page is counted once.
/// </summary>
public static partial class PostingDuplicateKey
{
    /// <summary>The key of a company and title.</summary>
    /// <example><code>PostingDuplicateKey.Of("Açme S.A.", "Dev .NET (Pleno)"); // "acme s a|dev net pleno"</code></example>
    public static string Of(string company, string title) => $"{Normalize(company)}|{Normalize(title)}";

    private static string Normalize(string text)
    {
        var withoutAccents = new StringBuilder();
        foreach (var character in text.Normalize(NormalizationForm.FormD))
        {
            if (CharUnicodeInfo.GetUnicodeCategory(character) == UnicodeCategory.NonSpacingMark) continue;
            withoutAccents.Append(character);
        }
        return NotLetterOrDigit().Replace(withoutAccents.ToString().ToLowerInvariant(), " ").Trim();
    }

    [GeneratedRegex(@"[^\p{L}\p{Nd}]+")]
    private static partial Regex NotLetterOrDigit();
}

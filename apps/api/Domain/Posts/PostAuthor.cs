using System.Text.RegularExpressions;

namespace Orbit.Api.Domain.Posts;

/// <summary>
/// Who signs the posts: what is known about them, the names they never want in a post (an employer, a client)
/// and how their last posts began, so the next one does not repeat them.
/// </summary>
public sealed class PostAuthor
{
    public const int MaxFactsLength = 20_000;
    public const int MaxNames = 20;
    public const int MaxNameLength = 80;
    public const int MaxRecentPosts = 30;
    private const int OpeningLength = 200;
    private static readonly TimeSpan MatchTimeout = TimeSpan.FromSeconds(1);

    private PostAuthor(string facts, IReadOnlyList<string> neverMention, IReadOnlyList<string> recentPosts)
    {
        Facts = facts;
        NeverMention = neverMention;
        RecentPosts = recentPosts;
    }

    public string Facts { get; }

    public IReadOnlyList<string> NeverMention { get; }

    /// <summary>How each of the last posts began, the newest last.</summary>
    public IReadOnlyList<string> RecentPosts { get; }

    /// <summary>Checks the sizes, leaves blank names out and keeps only how each of the last posts began.</summary>
    /// <example><code>PostAuthor.Create("Backend developer since 2022.", ["Acme"], ["Deadlocks..."]);</code></example>
    public static PostAuthor Create(string facts, IEnumerable<string> neverMention, IEnumerable<string> recentPosts)
    {
        if (facts.Length > MaxFactsLength)
        {
            throw new DomainRuleException(
                $"Expected the facts to have at most {MaxFactsLength} characters, received {facts.Length}");
        }
        var names = Written(neverMention).Select(name => RequiredText.Require(name, MaxNameLength, "name to avoid")).ToArray();
        if (names.Length > MaxNames)
        {
            throw new DomainRuleException($"Expected at most {MaxNames} names to avoid, received {names.Length}");
        }
        return new PostAuthor(facts.Trim(), names, Written(recentPosts).TakeLast(MaxRecentPosts).Select(OpeningOf).ToArray());
    }

    /// <summary>Whether a text holds a name the author never mentions, as a whole word and in any case.</summary>
    /// <example><code>author.Forbids("Working at ACME."); // true when "Acme" is to be avoided</code></example>
    public bool Forbids(string text) => NeverMention.Any(name => Regex.IsMatch(
        text, $@"(?<!\w){Regex.Escape(name)}(?!\w)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, MatchTimeout));

    private static IEnumerable<string> Written(IEnumerable<string> texts) =>
        texts.Select(text => text.Trim()).Where(text => text.Length > 0);

    private static string OpeningOf(string post) => post.Length <= OpeningLength ? post : post[..OpeningLength];
}

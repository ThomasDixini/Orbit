namespace Orbit.Api.Domain.Posts;

/// <summary>
/// The public page a post comes from. The writer opens it from this computer, so an address of this computer or
/// of the network around it is refused.
/// </summary>
public sealed record SourceLink
{
    public const int MaxLength = 2000;
    private static readonly string[] PrivateEndings = [".localhost", ".local", ".internal", ".lan", ".home", ".arpa"];

    private SourceLink(Uri address) => Address = address;

    public Uri Address { get; }

    public string Host => Address.IdnHost;

    /// <summary>Returns the link when it is a public https page; throws otherwise.</summary>
    /// <example><code>SourceLink.Create("https://redis.io/blog/incident");</code></example>
    public static SourceLink Create(string address) => Find(address) ?? throw new DomainRuleException(
        $"Expected the source to be a public https address, received {ReceivedValue.Quote(address)}");

    /// <summary>The link, or nothing when the text is not a public https page.</summary>
    /// <example><code>SourceLink.Find("not a link"); // null</code></example>
    public static SourceLink? Find(string address)
    {
        if (address.Length > MaxLength || !Uri.TryCreate(address.Trim(), UriKind.Absolute, out var uri)) return null;
        return IsPublicPage(uri) ? new SourceLink(uri) : null;
    }

    private static bool IsPublicPage(Uri uri) =>
        uri.Scheme == Uri.UriSchemeHttps && uri.IsDefaultPort && uri.UserInfo.Length == 0
        && uri.HostNameType == UriHostNameType.Dns && uri.IdnHost.Contains('.')
        && !PrivateEndings.Any(ending => uri.IdnHost.EndsWith(ending, StringComparison.OrdinalIgnoreCase));
}

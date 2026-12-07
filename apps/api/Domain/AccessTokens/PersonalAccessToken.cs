namespace Orbit.Api.Domain.AccessTokens;

/// <summary>
/// A long-lived credential a program (an agent, a script) sends to act for the user on the job tracker, so it
/// never needs the user's password. Only a hash of its secret is stored; the secret itself is shown once.
/// </summary>
public sealed class PersonalAccessToken
{
    public const int MaxNameLength = 60;

    public string Id { get; }
    public string Name { get; }
    public DateTimeOffset CreatedAt { get; }

    private PersonalAccessToken(string id, string name, DateTimeOffset createdAt)
    {
        Id = id;
        Name = name;
        CreatedAt = createdAt;
    }

    /// <summary>Builds a valid new token with a trimmed name that says which program uses it.</summary>
    /// <example><code>PersonalAccessToken.Create("t1", " OpenBot ", now).Name; // "OpenBot"</code></example>
    public static PersonalAccessToken Create(string id, string name, DateTimeOffset now) =>
        new(EntityId.Require(id, "access token id"),
            RequiredText.Require(name, MaxNameLength, "access token name"),
            now);

    /// <summary>Rebuilds a stored token as it was saved, without today's rules.</summary>
    /// <example><code>PersonalAccessToken.Restore("t1", "OpenBot", createdAt);</code></example>
    internal static PersonalAccessToken Restore(string id, string name, DateTimeOffset createdAt) =>
        new(id, name, createdAt);
}

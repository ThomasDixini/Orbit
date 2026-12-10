namespace Orbit.Api.Domain.Jobs;

/// <summary>
/// A job seen on the market, whether or not the user goes after it. Postings are the sample the market
/// analysis counts; the jobs the user pursues are <see cref="JobApplication"/>s, and a posting and the
/// application made from it share the same id.
/// </summary>
public sealed class JobPosting
{
    public string Id { get; }
    public JobDetails Details { get; }
    public PostingProfile Profile { get; }

    /// <summary>The day the posting was first seen; editing it later keeps this day.</summary>
    public DateOnly SeenOn { get; }

    public DateTimeOffset CreatedAt { get; }
    public DateTimeOffset UpdatedAt { get; }

    /// <summary>Equal for the same job published on different sites; see <see cref="PostingDuplicateKey"/>.</summary>
    public string DuplicateKey => PostingDuplicateKey.Of(Details.Company, Details.Title);

    private JobPosting(
        string id, JobDetails details, PostingProfile profile, DateOnly seenOn,
        DateTimeOffset createdAt, DateTimeOffset updatedAt)
    {
        Id = id;
        Details = details;
        Profile = profile;
        SeenOn = seenOn;
        CreatedAt = createdAt;
        UpdatedAt = updatedAt;
    }

    /// <summary>Builds a posting first seen on a day that is not in the future.</summary>
    /// <example><code>JobPosting.Create("li-1", details, profile, new DateOnly(2026, 12, 9), now).SeenOn;</code></example>
    public static JobPosting Create(
        string id, JobDetails details, PostingProfile profile, DateOnly seenOn, DateTimeOffset now)
    {
        RequireNotFarInTheFuture(seenOn, now);
        return new JobPosting(EntityId.Require(id, "job posting id"), details, profile, seenOn, now, now);
    }

    /// <summary>Rebuilds a stored posting as it was saved, without today's rules.</summary>
    /// <example><code>JobPosting.Restore("li-1", details, profile, day, created, updated);</code></example>
    internal static JobPosting Restore(
        string id, JobDetails details, PostingProfile profile, DateOnly seenOn,
        DateTimeOffset createdAt, DateTimeOffset updatedAt) =>
        new(id, details, profile, seenOn, createdAt, updatedAt);

    /// <summary>Returns the posting with new details and profile, keeping the day it was first seen.</summary>
    /// <example><code>posting.Edited(details, profile, now).SeenOn; // unchanged</code></example>
    public JobPosting Edited(JobDetails details, PostingProfile profile, DateTimeOffset now) =>
        new(Id, details, profile, SeenOn, CreatedAt, now);

    // One day of slack: the local date of a user behind UTC can be a day ahead of the UTC one.
    private static void RequireNotFarInTheFuture(DateOnly seenOn, DateTimeOffset now)
    {
        var latest = DateOnly.FromDateTime(now.UtcDateTime).AddDays(1);
        if (seenOn <= latest) return;
        throw new DomainRuleException(
            $"Expected the day the posting was seen to be {latest:yyyy-MM-dd} or earlier, received \"{seenOn:yyyy-MM-dd}\"");
    }
}

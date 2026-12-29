using Orbit.Api.Domain;
using Orbit.Api.Domain.Posts;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public sealed class PostBriefTests
{
    private static readonly PostAuthor Author = PostAuthor.Create("Backend developer.", [], []);

    [Fact]
    public void Create_TrimsTheSubjectAndTakesABlankLinkAsNone()
    {
        var brief = PostBrief.Create(" Lost 2h to a deadlock ", PostStyle.BehindTheScenes, " ", " ", Author);

        brief.Subject.ShouldBe("Lost 2h to a deadlock");
        brief.Source.ShouldBeEmpty();
        brief.Link.ShouldBeNull();
    }

    [Fact]
    public void Create_KeepsThePageOfTheNews()
    {
        var brief = PostBrief.Create("Redis", PostStyle.News, "", "https://redis.io/blog", Author);

        brief.Link!.Host.ShouldBe("redis.io");
    }

    [Theory]
    [InlineData(" ")]
    [InlineData(null)]
    public void Create_RefusesASubjectThatIsBlankOrTooLong(string? subject)
    {
        var received = subject ?? new string('x', PostBrief.MaxSubjectLength + 1);

        Should.Throw<DomainRuleException>(() => PostBrief.Create(received, PostStyle.News, "", "", Author))
            .Message.ShouldContain("subject of the post");
    }

    [Fact]
    public void Create_RefusesASourceThatIsTooLong()
    {
        var source = new string('x', PostBrief.MaxSourceLength + 1);

        Should.Throw<DomainRuleException>(() => PostBrief.Create("Redis", PostStyle.News, source, "", Author))
            .Message.ShouldContain("8001");
    }
}

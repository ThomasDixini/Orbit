using Orbit.Api.Domain.Posts;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public sealed class PostIdeaTests
{
    private static readonly PostAuthor Author = PostAuthor.Create("", ["Acme"], []);
    private static readonly SourceLink Page = SourceLink.Create("https://redis.io/blog");

    [Fact]
    public void IsFitFor_NewsNeedsAPageToCheck()
    {
        new PostIdea("Redis", "", PostStyle.News, Page).IsFitFor(Author).ShouldBeTrue();
        new PostIdea("Redis", "", PostStyle.News, null).IsFitFor(Author).ShouldBeFalse();
        new PostIdea("A deadlock", "", PostStyle.BehindTheScenes, null).IsFitFor(Author).ShouldBeTrue();
    }

    [Theory]
    [InlineData("")]
    [InlineData("O deadlock da Acme")]
    public void IsFitFor_RefusesAnEmptySubjectAndANameToAvoid(string subject) =>
        new PostIdea(subject, "", PostStyle.List, null).IsFitFor(Author).ShouldBeFalse();
}

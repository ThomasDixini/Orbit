using Orbit.Api.Domain;
using Orbit.Api.Domain.Posts;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public sealed class PostAuthorTests
{
    [Fact]
    public void Create_LeavesBlankNamesAndPostsOut()
    {
        var author = PostAuthor.Create("  Backend developer. ", [" Acme ", " "], ["", " Deadlocks... "]);

        author.Facts.ShouldBe("Backend developer.");
        author.NeverMention.ShouldBe(["Acme"]);
        author.RecentPosts.ShouldBe(["Deadlocks..."]);
    }

    [Fact]
    public void Create_KeepsOnlyHowTheLastPostsBegan()
    {
        var posts = Enumerable.Range(1, PostAuthor.MaxRecentPosts + 1).Select(number => $"{number} {new string('x', 300)}");

        var author = PostAuthor.Create("", [], posts);

        author.RecentPosts.Count.ShouldBe(PostAuthor.MaxRecentPosts);
        author.RecentPosts[0].ShouldStartWith("2 ");
        author.RecentPosts.ShouldAllBe(post => post.Length == 200);
    }

    [Fact]
    public void Create_RefusesTooManyFacts()
    {
        var error = Should.Throw<DomainRuleException>(
            () => PostAuthor.Create(new string('x', PostAuthor.MaxFactsLength + 1), [], []));

        error.Message.ShouldContain("20001");
    }

    [Fact]
    public void Create_RefusesTooManyNames()
    {
        var names = Enumerable.Range(0, PostAuthor.MaxNames + 1).Select(number => $"Company {number}");

        Should.Throw<DomainRuleException>(() => PostAuthor.Create("", names, [])).Message.ShouldContain("received 21");
    }

    [Theory]
    [InlineData("Trabalho na ACME.", true)]
    [InlineData("#acme", true)]
    [InlineData("Um acmeísta", false)]
    [InlineData("Uso C++ todo dia", true)]
    [InlineData("Uso C todo dia", false)]
    public void Forbids_FindsANameAsAWholeWord(string text, bool expected)
    {
        var author = PostAuthor.Create("", ["Acme", "C++"], []);

        author.Forbids(text).ShouldBe(expected);
    }
}

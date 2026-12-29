using Orbit.Api.Domain.Posts;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public sealed class PostDraftTests
{
    private static readonly PostAuthor Author = PostAuthor.Create("", ["Acme"], []);

    private static PostDraft Draft(string text, string title = "Deadlock", params string[] points) =>
        new("the lock", text, new PostCard(title, points));

    [Theory]
    [InlineData("Funciona — quase sempre", "Funciona, quase sempre")]
    [InlineData("Funciona – quase sempre", "Funciona, quase sempre")]
    [InlineData("Funciona—quase", "Funciona, quase")]
    [InlineData("De 10–20 ms", "De 10–20 ms")]
    [InlineData("Lista:\n– um\n– dois", "Lista:\n– um\n– dois")]
    [InlineData("back-end", "back-end")]
    public void Tidied_ChangesOnlyTheDashesBetweenWords(string written, string expected) =>
        Draft(written).Tidied().Text.ShouldBe(expected);

    [Fact]
    public void Tidied_ReachesTheCard()
    {
        var card = Draft("ok", "Um — dois", "três — quatro").Tidied().Card;

        card.Title.ShouldBe("Um, dois");
        card.Points.ShouldBe(["três, quatro"]);
    }

    [Fact]
    public void IsFitFor_RefusesANameToAvoidAnywhere()
    {
        Draft("Num sistema que mantenho").IsFitFor(Author).ShouldBeTrue();
        Draft("Na Acme").IsFitFor(Author).ShouldBeFalse();
        Draft("ok", "Acme").IsFitFor(Author).ShouldBeFalse();
        Draft("ok", "Deadlock", "na Acme").IsFitFor(Author).ShouldBeFalse();
    }

    [Theory]
    [InlineData(0, false)]
    [InlineData(PostDraft.MaxLength, true)]
    [InlineData(PostDraft.MaxLength + 1, false)]
    public void IsFitFor_KeepsWithinWhatLinkedInTakes(int length, bool expected) =>
        Draft(new string('x', length)).IsFitFor(Author).ShouldBe(expected);
}

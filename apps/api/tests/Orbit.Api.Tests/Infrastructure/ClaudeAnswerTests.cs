using Orbit.Api.Application.Posts;
using Orbit.Api.Infrastructure.Claude;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

public sealed class ClaudeAnswerTests
{
    [Fact]
    public void Read_ReturnsTheJsonShapedByTheSchema()
    {
        var answer = ClaudeAnswer.Read("""{"is_error":false,"result":"","structured_output":{"text":"ação"}}""");

        answer.GetProperty("text").GetString().ShouldBe("ação");
    }

    [Theory]
    [InlineData("""{"is_error":true,"api_error_status":null,"result":"Not logged in · Please run /login"}""", PostWriterProblem.SignedOut)]
    [InlineData("""{"is_error":true,"api_error_status":401,"result":"Invalid credentials"}""", PostWriterProblem.SignedOut)]
    [InlineData("""{"is_error":true,"api_error_status":404,"result":"There's an issue with the model"}""", PostWriterProblem.Failed)]
    [InlineData("""{"is_error":false,"result":"plain text"}""", PostWriterProblem.Failed)]
    [InlineData("[]", PostWriterProblem.Failed)]
    [InlineData("", PostWriterProblem.Failed)]
    [InlineData("error: unknown option", PostWriterProblem.Failed)]
    public void Read_NamesTheProblemOfAnythingElse(string printed, PostWriterProblem expected) =>
        Should.Throw<PostWriterException>(() => ClaudeAnswer.Read(printed)).Problem.ShouldBe(expected);

    [Fact]
    public void Read_QuotesOnlyTheBeginningOfALongText()
    {
        var error = Should.Throw<PostWriterException>(() => ClaudeAnswer.Read(new string('x', 5000)));

        error.Message.Length.ShouldBeLessThan(300);
    }
}

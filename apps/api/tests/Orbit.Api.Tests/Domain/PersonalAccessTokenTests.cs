using Orbit.Api.Domain;
using Orbit.Api.Domain.AccessTokens;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class PersonalAccessTokenTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 6, 12, 0, 0, TimeSpan.Zero);

    [Fact]
    public void Create_TrimsTheNameAndKeepsTheCreationTime()
    {
        var token = PersonalAccessToken.Create("t1", "  OpenBot  ", Now);

        (token.Id, token.Name, token.CreatedAt).ShouldBe(("t1", "OpenBot", Now));
    }

    [Theory]
    [InlineData("   ")]
    [InlineData("a name that is far too long to say which program uses this token, really")]
    public void Create_RejectsABlankOrTooLongName(string name)
    {
        var error = Should.Throw<DomainRuleException>(() => PersonalAccessToken.Create("t1", name, Now));

        error.Message.ShouldContain("access token name");
    }

    [Fact]
    public void Create_RejectsAMalformedId()
    {
        Should.Throw<DomainRuleException>(() => PersonalAccessToken.Create("not an id", "OpenBot", Now));
    }
}

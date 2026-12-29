using Orbit.Api.Domain;
using Orbit.Api.Domain.Posts;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public sealed class SourceLinkTests
{
    [Fact]
    public void Create_KeepsAPublicPage()
    {
        var link = SourceLink.Create(" https://redis.io/blog/incident?id=1 ");

        link.Host.ShouldBe("redis.io");
        link.Address.AbsoluteUri.ShouldBe("https://redis.io/blog/incident?id=1");
    }

    [Theory]
    [InlineData("not a link")]
    [InlineData("http://redis.io/blog")]
    [InlineData("https://localhost/api")]
    [InlineData("https://192.168.0.1/")]
    [InlineData("https://[::1]/")]
    [InlineData("https://router.local/")]
    [InlineData("https://intranet/")]
    [InlineData("https://redis.io:8443/")]
    [InlineData("https://user@redis.io/")]
    [InlineData("file:///C:/secret.txt")]
    public void Create_RefusesWhatIsNotAPublicPage(string address)
    {
        Should.Throw<DomainRuleException>(() => SourceLink.Create(address)).Message.ShouldContain(address);
        SourceLink.Find(address).ShouldBeNull();
    }

    [Fact]
    public void Find_RefusesAnEndlessAddress() =>
        SourceLink.Find($"https://redis.io/{new string('x', SourceLink.MaxLength)}").ShouldBeNull();
}

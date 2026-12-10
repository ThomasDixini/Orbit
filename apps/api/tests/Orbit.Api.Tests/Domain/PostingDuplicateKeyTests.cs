using Orbit.Api.Domain.Jobs;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class PostingDuplicateKeyTests
{
    [Fact]
    public void Of_IgnoresCaseAccentsAndPunctuation()
    {
        var key = PostingDuplicateKey.Of("  Açaí Pagamentos ", "Desenvolvedor(a) Back-end .NET");

        key.ShouldBe("acai pagamentos|desenvolvedor a back end net");
    }

    [Fact]
    public void Of_SeparatesCompanyFromTitle()
    {
        var oneWay = PostingDuplicateKey.Of("Acme Dev", "Ops");
        var otherWay = PostingDuplicateKey.Of("Acme", "Dev Ops");

        oneWay.ShouldNotBe(otherWay);
    }

    [Fact]
    public void Of_KeepsDigits()
    {
        var key = PostingDuplicateKey.Of("Acme", "Engineer II");

        PostingDuplicateKey.Of("Acme", "Engineer 2").ShouldNotBe(key);
    }
}

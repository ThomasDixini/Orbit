using Orbit.Api.Domain;
using Orbit.Api.Domain.Jobs;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class JobPostingTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 9, 12, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly Today = new(2026, 12, 9);

    private static JobDetails Details(string title = "Backend Dev", string company = "Acme") =>
        JobDetails.Create(title, company, JobSource.LinkedIn, WorkMode.Remote, null, null, []);

    private static PostingProfile Profile(Seniority seniority = Seniority.Mid) =>
        PostingProfile.Create(seniority, "BR", "pt", null);

    [Fact]
    public void Create_KeepsTheDayItWasSeenAndStampsTheTimes()
    {
        var posting = JobPosting.Create("li-1", Details(), Profile(), Today, Now);

        (posting.Id, posting.SeenOn, posting.CreatedAt, posting.UpdatedAt).ShouldBe(("li-1", Today, Now, Now));
    }

    [Fact]
    public void Create_AcceptsTomorrowForAUserAheadOfUtc()
    {
        var posting = JobPosting.Create("li-1", Details(), Profile(), Today.AddDays(1), Now);

        posting.SeenOn.ShouldBe(Today.AddDays(1));
    }

    [Fact]
    public void Create_RejectsADayFurtherInTheFuture()
    {
        var exception = Should.Throw<DomainRuleException>(
            () => JobPosting.Create("li-1", Details(), Profile(), Today.AddDays(2), Now));

        exception.Message.ShouldContain("\"2026-12-11\"");
    }

    [Fact]
    public void Create_RejectsAnIdWithSymbols()
    {
        var exception = Should.Throw<DomainRuleException>(
            () => JobPosting.Create("li/1", Details(), Profile(), Today, Now));

        exception.Message.ShouldContain("\"li/1\"");
    }

    [Fact]
    public void Edited_ReplacesDetailsAndProfileButKeepsTheDaySeenAndCreationTime()
    {
        var posting = JobPosting.Create("li-1", Details(), Profile(), Today, Now);

        var edited = posting.Edited(Details("Senior Dev"), Profile(Seniority.Senior), Now.AddDays(3));

        (edited.Details.Title, edited.Profile.Seniority, edited.SeenOn, edited.CreatedAt, edited.UpdatedAt)
            .ShouldBe(("Senior Dev", Seniority.Senior, Today, Now, Now.AddDays(3)));
    }

    [Fact]
    public void DuplicateKey_IsTheSameForTheSameJobWrittenDifferently()
    {
        var onLinkedIn = JobPosting.Create("li-1", Details("Dev .NET (Pleno)", "Açme S.A."), Profile(), Today, Now);
        var onCareers = JobPosting.Create("gh-9", Details("DEV .NET – Pleno", "ACME S.A."), Profile(), Today, Now);

        onLinkedIn.DuplicateKey.ShouldBe("acme s a|dev net pleno");
        onCareers.DuplicateKey.ShouldBe(onLinkedIn.DuplicateKey);
    }
}

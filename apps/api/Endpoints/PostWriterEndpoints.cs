using Orbit.Api.Application.Posts;
using Orbit.Api.Infrastructure.Auth;
using Orbit.Api.Infrastructure.Claude;

namespace Orbit.Api.Endpoints;

/// <summary>HTTP routes that write LinkedIn posts for the browser extension.</summary>
public static class PostWriterEndpoints
{
    /// <summary>
    /// Maps <c>POST /post-drafts</c>, which writes versions of a post, and <c>POST /post-ideas</c>, which suggests
    /// subjects. Both are open to personal access tokens, answer as <see cref="SlowAnswer"/> says and keep nothing.
    /// </summary>
    /// <example><code>app.MapPostWriterEndpoints();</code></example>
    public static IEndpointRouteBuilder MapPostWriterEndpoints(this IEndpointRouteBuilder routes)
    {
        routes.MapPost("/post-drafts", Write)
            .RequireAuthorization(AccessPolicies.PostWriter).RequireRateLimiting(PostWriterRegistration.RateLimitPolicy);
        routes.MapPost("/post-ideas", Suggest)
            .RequireAuthorization(AccessPolicies.PostWriter).RequireRateLimiting(PostWriterRegistration.RateLimitPolicy);
        return routes;
    }

    private static IResult Write(WritePostRequest request, WritePostDrafts writePostDrafts, CancellationToken cancellationToken)
    {
        // Read before the answer starts, so a brief that breaks a rule is still a 400.
        var brief = request.ToBrief();
        return SlowAnswer.Of(token => writePostDrafts.ExecuteAsync(brief, token), cancellationToken);
    }

    private static IResult Suggest(PostAuthorBody request, SuggestPostIdeas suggestPostIdeas, CancellationToken cancellationToken)
    {
        var author = request.ToAuthor();
        return SlowAnswer.Of(
            async token => new PostIdeasResponse(
                (await suggestPostIdeas.ExecuteAsync(author, token)).Select(PostIdeaResponse.From).ToArray()),
            cancellationToken);
    }
}

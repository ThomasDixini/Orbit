using Orbit.Api.Application.Jobs;
using Orbit.Api.Infrastructure.Auth;

namespace Orbit.Api.Endpoints;

/// <summary>HTTP routes for the job postings seen on the market.</summary>
public static class JobPostingEndpoints
{
    /// <summary>
    /// Maps <c>GET /job-postings?since=yyyy-MM-dd</c>, <c>PUT /job-postings/{id}</c> and
    /// <c>DELETE /job-postings/{id}</c>. Listing and saving are open to personal access tokens, so an agent
    /// can record what it finds; deleting is for the signed-in user only, so an agent never erases the sample.
    /// </summary>
    /// <example><code>app.MapJobPostingEndpoints();</code></example>
    public static IEndpointRouteBuilder MapJobPostingEndpoints(this IEndpointRouteBuilder routes)
    {
        var postings = routes.MapGroup("/job-postings");
        postings.MapGet("", ListAsync).RequireAuthorization(AccessPolicies.JobTracker);
        postings.MapPut("/{id}", SaveAsync).RequireAuthorization(AccessPolicies.JobTracker);
        postings.MapDelete("/{id}", DeleteAsync);
        return routes;
    }

    private static async Task<IResult> ListAsync(
        DateOnly? since, ListJobPostings listJobPostings, CancellationToken cancellationToken)
    {
        var postings = await listJobPostings.ExecuteAsync(since ?? DateOnly.MinValue, cancellationToken);
        return Results.Ok(postings.Select(JobPostingResponse.From));
    }

    private static async Task<IResult> SaveAsync(
        string id, SaveJobPostingRequest request, SaveJobPosting saveJobPosting, CancellationToken cancellationToken)
    {
        var saved = await saveJobPosting.ExecuteAsync(request.ToCommand(id), cancellationToken);
        return Results.Ok(JobPostingResponse.From(saved));
    }

    private static async Task<IResult> DeleteAsync(
        string id, DeleteJobPosting deleteJobPosting, CancellationToken cancellationToken)
    {
        await deleteJobPosting.ExecuteAsync(id, cancellationToken);
        return Results.NoContent();
    }
}

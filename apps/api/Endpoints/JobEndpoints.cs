using Orbit.Api.Application.Jobs;
using Orbit.Api.Infrastructure.Auth;

namespace Orbit.Api.Endpoints;

/// <summary>HTTP routes for the job applications the user tracks.</summary>
public static class JobEndpoints
{
    /// <summary>
    /// Maps <c>GET /jobs</c>, <c>PUT /jobs/{id}</c>, <c>POST /jobs/{id}/moves</c>,
    /// <c>DELETE /jobs/{id}/moves/last</c> and <c>DELETE /jobs/{id}</c>. They are open to personal access
    /// tokens too, so an agent can track the jobs it finds and applies to.
    /// </summary>
    /// <example><code>app.MapJobEndpoints();</code></example>
    public static IEndpointRouteBuilder MapJobEndpoints(this IEndpointRouteBuilder routes)
    {
        var jobs = routes.MapGroup("/jobs").RequireAuthorization(AccessPolicies.JobTracker);
        jobs.MapGet("", ListAsync);
        jobs.MapPut("/{id}", SaveAsync);
        jobs.MapPost("/{id}/moves", MoveAsync);
        jobs.MapDelete("/{id}/moves/last", UndoMoveAsync);
        jobs.MapDelete("/{id}", DeleteAsync);
        return routes;
    }

    private static async Task<IResult> ListAsync(ListJobs listJobs, CancellationToken cancellationToken)
    {
        var jobs = await listJobs.ExecuteAsync(cancellationToken);
        return Results.Ok(jobs.Select(JobResponse.From));
    }

    private static async Task<IResult> SaveAsync(
        string id, SaveJobRequest request, SaveJob saveJob, CancellationToken cancellationToken)
    {
        var saved = await saveJob.ExecuteAsync(request.ToCommand(id), cancellationToken);
        return Results.Ok(JobResponse.From(saved));
    }

    private static async Task<IResult> MoveAsync(
        string id, MoveJobRequest request, MoveJob moveJob, CancellationToken cancellationToken)
    {
        var moved = await moveJob.ExecuteAsync(request.ToCommand(id), cancellationToken);
        return Results.Ok(JobResponse.From(moved));
    }

    private static async Task<IResult> UndoMoveAsync(
        string id, UndoJobMove undoJobMove, CancellationToken cancellationToken)
    {
        var undone = await undoJobMove.ExecuteAsync(id, cancellationToken);
        return Results.Ok(JobResponse.From(undone));
    }

    private static async Task<IResult> DeleteAsync(
        string id, DeleteJob deleteJob, CancellationToken cancellationToken)
    {
        await deleteJob.ExecuteAsync(id, cancellationToken);
        return Results.NoContent();
    }
}

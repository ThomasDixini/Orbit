using Orbit.Api.Application.Jobs;

namespace Orbit.Api.Endpoints;

/// <summary>HTTP routes for the job applications the user tracks.</summary>
public static class JobEndpoints
{
    /// <summary>
    /// Maps <c>GET /jobs</c>, <c>PUT /jobs/{id}</c>, <c>POST /jobs/{id}/moves</c>,
    /// <c>DELETE /jobs/{id}/moves/last</c> and <c>DELETE /jobs/{id}</c>.
    /// </summary>
    /// <example><code>app.MapJobEndpoints();</code></example>
    public static IEndpointRouteBuilder MapJobEndpoints(this IEndpointRouteBuilder routes)
    {
        routes.MapGet("/jobs", ListAsync);
        routes.MapPut("/jobs/{id}", SaveAsync);
        routes.MapPost("/jobs/{id}/moves", MoveAsync);
        routes.MapDelete("/jobs/{id}/moves/last", UndoMoveAsync);
        routes.MapDelete("/jobs/{id}", DeleteAsync);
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

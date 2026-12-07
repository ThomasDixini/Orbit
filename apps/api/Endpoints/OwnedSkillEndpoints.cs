using Orbit.Api.Application.Jobs;
using Orbit.Api.Infrastructure.Auth;

namespace Orbit.Api.Endpoints;

/// <summary>HTTP routes for the skills the user has.</summary>
public static class OwnedSkillEndpoints
{
    /// <summary>
    /// Maps <c>GET /owned-skills</c>, <c>PUT /owned-skills</c> and <c>DELETE /owned-skills?name=</c>; the
    /// name travels in the body or query string because names like "C#" break path segments. A personal access
    /// token may read the skills (to rank the jobs it finds) but not change them.
    /// </summary>
    /// <example><code>app.MapOwnedSkillEndpoints();</code></example>
    public static IEndpointRouteBuilder MapOwnedSkillEndpoints(this IEndpointRouteBuilder routes)
    {
        routes.MapGet("/owned-skills", ListAsync).RequireAuthorization(AccessPolicies.JobTracker);
        routes.MapPut("/owned-skills", AddAsync);
        routes.MapDelete("/owned-skills", RemoveAsync);
        return routes;
    }

    private static async Task<IResult> ListAsync(ListOwnedSkills listOwnedSkills, CancellationToken cancellationToken)
    {
        var skills = await listOwnedSkills.ExecuteAsync(cancellationToken);
        return Results.Ok(skills.Select(OwnedSkillResponse.From));
    }

    private static async Task<IResult> AddAsync(
        AddOwnedSkillRequest request, AddOwnedSkill addOwnedSkill, CancellationToken cancellationToken)
    {
        var added = await addOwnedSkill.ExecuteAsync(request.Name, cancellationToken);
        return Results.Ok(OwnedSkillResponse.From(added));
    }

    private static async Task<IResult> RemoveAsync(
        string name, RemoveOwnedSkill removeOwnedSkill, CancellationToken cancellationToken)
    {
        await removeOwnedSkill.ExecuteAsync(name, cancellationToken);
        return Results.NoContent();
    }
}

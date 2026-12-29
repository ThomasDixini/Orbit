using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using Orbit.Api.Application.Posts;

namespace Orbit.Api.Infrastructure.Claude;

/// <summary>Wires who writes the posts.</summary>
public static class PostWriterRegistration
{
    /// <summary>The cap on posts being written at once: each one is a program running on this computer.</summary>
    public const string RateLimitPolicy = "post-writer";
    private const int WrittenAtOnce = 2;

    /// <summary>Registers the use cases, the Claude Code of this computer behind them and the cap.</summary>
    /// <example><code>builder.Services.AddPostWriter();</code></example>
    public static IServiceCollection AddPostWriter(this IServiceCollection services)
    {
        services.AddSingleton(provider => ClaudeOptions.FromConfiguration(provider.GetRequiredService<IConfiguration>()));
        services.AddSingleton<IClaude, ClaudeCommand>();
        services.AddSingleton<IPostWriter, ClaudePostWriter>();
        services.AddScoped<WritePostDrafts>();
        services.AddScoped<SuggestPostIdeas>();
        services.Configure<RateLimiterOptions>(options => options.AddConcurrencyLimiter(RateLimitPolicy, Limit));
        return services;
    }

    private static void Limit(ConcurrencyLimiterOptions limiter)
    {
        limiter.PermitLimit = WrittenAtOnce;
        limiter.QueueLimit = 0;
    }
}

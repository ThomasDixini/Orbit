using System.Threading.RateLimiting;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;

namespace Orbit.Api.Infrastructure.Auth;

/// <summary>
/// Caps how often one address may try to sign in or sign up, so a password cannot be guessed by brute force
/// once Orbit is reachable from the internet through a tunnel.
/// </summary>
public static class SignInRateLimit
{
    public const string PolicyName = "sign-in";
    public const string AttemptsPerMinuteKey = "Auth:SignInAttemptsPerMinute";
    public const int DefaultAttemptsPerMinute = 10;
    private const string UnknownAddress = "unknown";

    /// <summary>
    /// Registers the policy (read lazily from <c>Auth:SignInAttemptsPerMinute</c>, default 10) and trusts the
    /// client address a tunnel on this computer forwards, so each caller gets its own allowance instead of all
    /// of them sharing the tunnel's.
    /// </summary>
    /// <example><code>builder.Services.AddSignInRateLimit();</code></example>
    public static IServiceCollection AddSignInRateLimit(this IServiceCollection services)
    {
        // The defaults only trust a proxy on loopback, which is where the tunnel's agent runs, and read only
        // the last address of the header: the one that agent wrote, not one the caller made up.
        services.Configure<ForwardedHeadersOptions>(options => options.ForwardedHeaders = ForwardedHeaders.XForwardedFor);
        services.AddRateLimiter(_ => { });
        services.AddOptions<RateLimiterOptions>().Configure<IConfiguration>(AddPolicy);
        return services;
    }

    /// <summary>Reads the attempts allowed per minute; anything below one is a misconfiguration.</summary>
    /// <example><code>var attempts = SignInRateLimit.AttemptsPerMinute(configuration);</code></example>
    public static int AttemptsPerMinute(IConfiguration configuration)
    {
        var attempts = configuration.GetValue(AttemptsPerMinuteKey, DefaultAttemptsPerMinute);
        if (attempts < 1)
        {
            throw new InvalidOperationException(
                $"Expected {AttemptsPerMinuteKey} to be a whole number of at least 1, received {attempts}");
        }
        return attempts;
    }

    private static void AddPolicy(RateLimiterOptions options, IConfiguration configuration)
    {
        var attempts = AttemptsPerMinute(configuration);
        options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
        options.AddPolicy(PolicyName, context => RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? UnknownAddress,
            _ => WindowOf(attempts)));
    }

    private static FixedWindowRateLimiterOptions WindowOf(int attempts) => new()
    {
        PermitLimit = attempts,
        Window = TimeSpan.FromMinutes(1),
        QueueLimit = 0,
    };
}

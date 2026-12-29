using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using Orbit.Api.Application;
using Orbit.Api.Application.AccessTokens;
using Orbit.Api.Application.Users;

namespace Orbit.Api.Infrastructure.Auth;

/// <summary>Wires password hashing, token issuing and the check of the token every request carries.</summary>
public static class AuthRegistration
{
    /// <summary>
    /// Registers the options (read lazily from configuration), the hasher, the issuer, the current-user
    /// accessor, whether sign-ups are taken, the cap on sign-in attempts, personal access tokens and bearer
    /// authentication. Endpoints are closed unless they opt out,
    /// and access tokens only reach the routes that opt in to <see cref="AccessPolicies.JobTracker"/> or
    /// <see cref="AccessPolicies.PostWriter"/>.
    /// </summary>
    /// <example><code>builder.Services.AddOrbitAuth(isDevelopment, "auth-dev.key");</code></example>
    public static IServiceCollection AddOrbitAuth(
        this IServiceCollection services, bool isDevelopment, string developmentKeyPath)
    {
        services.AddSingleton(provider =>
            AuthOptions.FromConfiguration(
                provider.GetRequiredService<IConfiguration>(), isDevelopment, developmentKeyPath));
        services.AddHttpContextAccessor();
        services.AddSingleton<ICurrentUser, HttpContextCurrentUser>();
        services.AddSingleton<IPasswordHasher, Pbkdf2PasswordHasher>();
        services.AddSingleton<ITokenIssuer, JwtTokenIssuer>();
        services.AddSingleton<SignIn>();
        services.AddScoped<RegisterUser>();
        services.AddSingleton(provider => RegistrationPolicyOf(provider.GetRequiredService<IConfiguration>()));
        services.AddSignInRateLimit();
        AddAccessTokens(services);
        AddBearerAuthentication(services);
        return services;
    }

    public const string RegistrationOpenKey = "Auth:RegistrationOpen";

    private static RegistrationPolicy RegistrationPolicyOf(IConfiguration configuration) =>
        new(configuration.GetValue(RegistrationOpenKey, true));

    private static void AddBearerAuthentication(IServiceCollection services)
    {
        services.AddAuthentication(BearerSchemeSelector)
            .AddPolicyScheme(BearerSchemeSelector, null, selector => selector.ForwardDefaultSelector = SchemeFor)
            .AddJwtBearer()
            .AddScheme<AuthenticationSchemeOptions, PersonalAccessTokenHandler>(
                PersonalAccessTokenHandler.SchemeName, null);
        services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
            .Configure<AuthOptions>(Configure);
        services.AddAuthorization(options =>
        {
            options.FallbackPolicy = AccessPolicies.SignedInUser();
            options.AddPolicy(AccessPolicies.JobTracker, AccessPolicies.AnyAuthenticatedCaller());
            options.AddPolicy(AccessPolicies.PostWriter, AccessPolicies.AnyAuthenticatedCaller());
        });
    }

    // Both kinds of token travel as "Authorization: Bearer"; the secret's prefix tells which handler reads it.
    private const string BearerSchemeSelector = "OrbitBearer";

    private static string SchemeFor(HttpContext context) =>
        PersonalAccessTokenHandler.CarriesAccessToken(context)
            ? PersonalAccessTokenHandler.SchemeName
            : JwtBearerDefaults.AuthenticationScheme;

    private static void AddAccessTokens(IServiceCollection services)
    {
        services.AddSingleton<IAccessTokenSecrets, Sha256AccessTokenSecrets>();
        services.AddScoped<CreatePersonalAccessToken>();
        services.AddScoped<ListPersonalAccessTokens>();
        services.AddScoped<RevokePersonalAccessToken>();
        services.AddScoped<ResolvePersonalAccessToken>();
    }

    private static void Configure(JwtBearerOptions bearer, AuthOptions auth)
    {
        // Keep "sub" as it is in the token instead of mapping it to a long claim type.
        bearer.MapInboundClaims = false;
        bearer.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = auth.Issuer,
            ValidateAudience = true,
            ValidAudience = AuthOptions.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(auth.SigningKey),
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30),
        };
    }
}

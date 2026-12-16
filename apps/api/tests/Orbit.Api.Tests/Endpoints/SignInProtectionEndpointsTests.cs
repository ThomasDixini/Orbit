using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Orbit.Api.Endpoints;
using Orbit.Api.Infrastructure.Auth;
using Shouldly;

namespace Orbit.Api.Tests.Endpoints;

/// <summary>What keeps an Orbit reached through a tunnel safe: no new accounts, and few guesses per minute.</summary>
public sealed class SignInProtectionEndpointsTests : IDisposable
{
    private readonly ApiFactory _factory = new();

    public void Dispose() => _factory.Dispose();

    private WebApplicationFactory<Program> FactoryWith(string key, string value) =>
        _factory.WithWebHostBuilder(builder => builder.UseSetting(key, value));

    private static Task<HttpResponseMessage> WrongLoginAsync(HttpClient client) =>
        client.PostAsJsonAsync("/auth/login", new LoginRequest("ana@mail.com", "wrong-password"));

    // Sent as the tunnel's agent does: from loopback, naming the caller in X-Forwarded-For.
    private static Task<HttpResponseMessage> WrongLoginThroughTunnelAsync(HttpClient client, string caller)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/auth/login")
        {
            Content = JsonContent.Create(new LoginRequest("ana@mail.com", "wrong-password")),
        };
        request.Headers.Add("X-Forwarded-For", caller);
        return client.SendAsync(request);
    }

    [Fact]
    public async Task Register_OnAServerClosedToSignUpsIsForbidden()
    {
        var client = FactoryWith(AuthRegistration.RegistrationOpenKey, "false").CreateClient();

        var response = await client.PostAsJsonAsync(
            "/auth/register", new RegisterRequest("Ana", "ana@mail.com", "orbit-2026"));

        response.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Login_StillWorksOnAServerClosedToSignUps()
    {
        _factory.CreateClientFor("ana@mail.com");
        var client = FactoryWith(AuthRegistration.RegistrationOpenKey, "false").CreateClient();

        var response = await client.PostAsJsonAsync(
            "/auth/login", new LoginRequest("ana@mail.com", ApiFactory.DefaultPassword));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Login_AttemptsPastTheCapAreTooManyRequests()
    {
        var client = FactoryWith(SignInRateLimit.AttemptsPerMinuteKey, "2").CreateClient();
        await WrongLoginAsync(client);
        await WrongLoginAsync(client);

        var response = await WrongLoginAsync(client);

        response.StatusCode.ShouldBe(HttpStatusCode.TooManyRequests);
    }

    [Fact]
    public async Task Login_EachCallerBehindTheTunnelHasItsOwnAllowance()
    {
        var client = _factory.WithWebHostBuilder(builder => builder
            .UseSetting(SignInRateLimit.AttemptsPerMinuteKey, "1")
            .ConfigureServices(services => services.AddTransient<IStartupFilter, LoopbackConnectionStartupFilter>()))
            .CreateClient();
        await WrongLoginThroughTunnelAsync(client, "203.0.113.5");

        var other = await WrongLoginThroughTunnelAsync(client, "198.51.100.7");
        var again = await WrongLoginThroughTunnelAsync(client, "203.0.113.5");

        other.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        again.StatusCode.ShouldBe(HttpStatusCode.TooManyRequests);
    }

    [Theory]
    [InlineData("0")]
    [InlineData("-3")]
    public void AttemptsPerMinute_BelowOneIsAMisconfiguration(string attempts)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection([new(SignInRateLimit.AttemptsPerMinuteKey, attempts)])
            .Build();

        var error = Should.Throw<InvalidOperationException>(() => SignInRateLimit.AttemptsPerMinute(configuration));

        error.Message.ShouldContain(attempts);
    }

    [Fact]
    public void AttemptsPerMinute_DefaultsToTen()
    {
        var configuration = new ConfigurationBuilder().Build();

        SignInRateLimit.AttemptsPerMinute(configuration).ShouldBe(10);
    }
}

/// <summary>
/// Makes every request arrive from loopback, as one through the tunnel's agent does; the test server
/// leaves the address empty.
/// </summary>
internal sealed class LoopbackConnectionStartupFilter : IStartupFilter
{
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        app.Use((context, nextMiddleware) =>
        {
            context.Connection.RemoteIpAddress = IPAddress.Loopback;
            return nextMiddleware(context);
        });
        next(app);
    };
}

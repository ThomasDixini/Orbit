namespace Orbit.Api.Application.Users;

/// <summary>Whether this server takes new accounts; one opened to the internet does not.</summary>
/// <param name="IsOpen">From <c>Auth:RegistrationOpen</c> (default true).</param>
public sealed record RegistrationPolicy(bool IsOpen)
{
    public static readonly RegistrationPolicy Open = new(true);
    public static readonly RegistrationPolicy Closed = new(false);

    /// <summary>Fails when no account may be created here.</summary>
    /// <example><code>policy.RequireOpen();</code></example>
    public void RequireOpen()
    {
        if (!IsOpen) throw new RegistrationClosedException();
    }
}

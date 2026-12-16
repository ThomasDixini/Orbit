namespace Orbit.Api.Application.Users;

/// <summary>
/// Raised when someone tries to create an account on a server that does not take new ones: an Orbit reached
/// from the internet (through a tunnel) only serves the accounts it already has.
/// </summary>
/// <example><code>throw new RegistrationClosedException();</code></example>
public sealed class RegistrationClosedException()
    : Exception("Expected a server that takes new accounts, received a request on one where registration is closed (Auth:RegistrationOpen=false)");

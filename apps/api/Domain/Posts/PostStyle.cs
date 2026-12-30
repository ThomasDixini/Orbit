namespace Orbit.Api.Domain.Posts;

/// <summary>
/// How a post tells its subject: something that happened in the area and what it changes, something the author
/// lived, or a short numbered list.
/// </summary>
public enum PostStyle
{
    News,
    BehindTheScenes,
    List,
}

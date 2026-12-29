using Orbit.Api.Domain.Posts;

namespace Orbit.Api.Endpoints;

/// <summary>Body of <c>POST /post-ideas</c>, and who signs the post in <c>POST /post-drafts</c>.</summary>
public sealed record PostAuthorBody(
    string Facts, IReadOnlyList<string> NeverMention, IReadOnlyList<string> RecentPosts)
{
    public PostAuthor ToAuthor() => PostAuthor.Create(Facts, NeverMention, RecentPosts);
}

/// <summary>
/// Body of <c>POST /post-drafts</c>. Source is the text of a post the author is reacting to and Link the page of
/// a news item; both may be left out.
/// </summary>
public sealed record WritePostRequest(
    string Subject, PostStyle Style, PostAuthorBody Author, string Source = "", string Link = "")
{
    public PostBrief ToBrief() => PostBrief.Create(Subject, Style, Source, Link, Author.ToAuthor());
}

public sealed record PostIdeaResponse(string Subject, string Why, PostStyle Style, string Link)
{
    public static PostIdeaResponse From(PostIdea idea) =>
        new(idea.Subject, idea.Why, idea.Style, idea.Link?.Address.AbsoluteUri ?? "");
}

public sealed record PostIdeasResponse(IReadOnlyList<PostIdeaResponse> Ideas);

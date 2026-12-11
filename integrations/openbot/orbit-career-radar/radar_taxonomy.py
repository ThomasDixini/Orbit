"""Which roles and skills a job posting names.

Roles are matched by the phrases companies write in titles; skills by the names and spellings they use. The
user's `roles.json` adds roles that appear later: {"Agent Ops": ["agent ops", "agentops"]}.
"""

from __future__ import annotations

import re

ROLES: dict[str, list[str]] = {
    "AI Engineer": ["ai engineer", "ai/ml engineer", "applied ai", "llm engineer", "agent engineer",
                    "agentic engineer", "genai engineer", "ai software engineer", "ai product engineer"],
    "Forward Deployed Engineer": ["forward deployed", "forward-deployed", "fde"],
    "Machine Learning Engineer": ["machine learning engineer", "ml engineer", "mlops", "research engineer"],
    "Founding Engineer": ["founding engineer", "founding software engineer", "founding full"],
    "Product Engineer": ["product engineer"],
    "Backend Engineer": ["backend", "back-end", "back end"],
    "Full Stack Engineer": ["full stack", "full-stack", "fullstack"],
    "Frontend Engineer": ["frontend", "front-end", "front end"],
    "Platform / DevOps / SRE": ["platform engineer", "devops", "sre", "site reliability", "infrastructure engineer",
                                "cloud engineer"],
    "Data Engineer": ["data engineer", "analytics engineer"],
    "Solutions Engineer": ["solutions engineer", "solutions architect", "sales engineer", "customer engineer",
                           "implementation engineer"],
    "Security Engineer": ["security engineer", "appsec"],
    "Mobile Engineer": ["mobile engineer", "mobile developer", "ios engineer", "android engineer", "ios developer",
                        "android developer"],
    "Engineering Manager": ["engineering manager", "head of engineering", "vp of engineering"],
}

SKILLS: dict[str, list[str]] = {
    "C#": ["c#"], ".NET": [".net", "dotnet", "asp.net"], "Java": ["java"], "Kotlin": ["kotlin"],
    "Python": ["python"], "Go": ["golang", "go engineer"], "Rust": ["rust"], "Ruby": ["ruby", "rails"],
    "TypeScript": ["typescript"], "Node.js": ["node.js", "nodejs"], "React": ["react"], "Angular": ["angular"],
    "AWS": ["aws"], "Azure": ["azure"], "GCP": ["gcp", "google cloud"], "Docker": ["docker"],
    "Kubernetes": ["kubernetes", "k8s"], "Terraform": ["terraform"], "PostgreSQL": ["postgres", "postgresql"],
    "SQL": ["sql"], "Redis": ["redis"], "Kafka": ["kafka"], "RabbitMQ": ["rabbitmq"],
    "Microservices": ["microservices", "distributed systems"], "CI/CD": ["ci/cd"],
    "Observability": ["observability"], "LLM": ["llm", "llms", "large language model"],
    "AI Agents": ["ai agents", "agentic", "agent workflows"], "RAG": ["rag", "retrieval augmented"],
    "Evals": ["evals"], "MCP": ["mcp"], "Claude Code": ["claude code", "coding agents"],
    "PyTorch": ["pytorch"],
}

TITLE = re.compile(r"\b((?:[A-Z][A-Za-z+/.-]*[ ]){1,3}(?:Engineer|Developer|Architect))s?\b")
LEVEL = r"(?:senior|sr\.?|staff|principal|lead|junior|mid|founding|and|a|an|the|our)"
LEVELS = re.compile(rf"^(?:{LEVEL}(?:\s*/\s*|\s+))+", re.I)


def phrase_pattern(phrases: list[str]) -> re.Pattern[str]:
    """Matches any of the phrases as whole words, ignoring case.

    >>> bool(phrase_pattern(["rag"]).search("storage")), bool(phrase_pattern(["rag"]).search("RAG pipelines"))
    (False, True)
    """
    alternatives = "|".join(re.escape(phrase) for phrase in phrases)
    return re.compile(rf"(?<![A-Za-z0-9])(?:{alternatives})(?![A-Za-z0-9#])", re.I)


class Taxonomy:
    """The roles and skills to look for."""

    def __init__(self, extra_roles: dict[str, list[str]] | None = None) -> None:
        roles = {**ROLES, **(extra_roles or {})}
        self._roles = {name: phrase_pattern(phrases) for name, phrases in roles.items()}
        self._skills = {name: phrase_pattern(phrases) for name, phrases in SKILLS.items()}

    def roles_in(self, text: str) -> list[str]:
        """The roles a text names.

        >>> Taxonomy().roles_in("Acme | Forward Deployed Engineer, AI Engineer | Remote")
        ['AI Engineer', 'Forward Deployed Engineer']
        """
        return [name for name, pattern in self._roles.items() if pattern.search(text)]

    def skills_in(self, text: str) -> list[str]:
        """The skills a text names.

        >>> Taxonomy().skills_in("We use Python, Postgres and LLMs")
        ['Python', 'PostgreSQL', 'LLM']
        """
        return [name for name, pattern in self._skills.items() if pattern.search(text)]

    def unknown_titles(self, header: str) -> list[str]:
        """Titles in a posting's first line that no role covers: the candidates for new roles.

        >>> Taxonomy().unknown_titles("Acme | Senior Context Engineer | Remote")
        ['Context Engineer']
        """
        titles = (LEVELS.sub("", match).strip() for match in TITLE.findall(header))
        generic = {"Engineer", "Developer", "Software Engineer", "Software Developer", "Architect"}
        return sorted({title for title in titles if title not in generic and not self.roles_in(title)})

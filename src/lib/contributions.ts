export type Activity = { date: string; count: number; level: number };

const githubUrl = "https://github-contributions-api.jogruber.de/v4/ESHAYAT102?y=last";
const gitlabUrl = "https://gitlab.eshayat.com/api/v4/users/1/events";

const contributionTargets = new Set([
  "MergeRequest", "Issue", "WorkItem", "DesignManagement::Design",
]);
const contributionActions = new Set([
  "opened", "created", "closed", "merged", "approved", "updated", "deleted", "destroyed",
]);

type GitLabEvent = {
  id: number;
  author_username: string;
  created_at: string;
  action_name: string;
  target_type: string | null;
  push_data?: object | null;
};

async function fetchGitHub(signal: AbortSignal): Promise<Activity[]> {
  const response = await fetch(githubUrl, { signal });
  if (!response.ok) throw new Error("GitHub contributions unavailable");
  const { contributions } = (await response.json()) as { contributions: Activity[] };
  return contributions;
}

async function fetchGitLab(signal: AbortSignal): Promise<Map<string, number>> {
  const firstDay = new Date();
  firstDay.setUTCFullYear(firstDay.getUTCFullYear() - 1);
  const after = firstDay.toISOString().slice(0, 10);
  const counts = new Map<string, number>();
  const seen = new Set<number>();
  let page = "1";

  while (page) {
    const url = new URL(gitlabUrl);
    url.search = new URLSearchParams({ after, per_page: "100", page }).toString();
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error("GitLab contributions unavailable");
    const events = (await response.json()) as GitLabEvent[];

    for (const event of events) {
      if (event.author_username !== "eshayat" || seen.has(event.id)) continue;
      seen.add(event.id);

      // GitLab counts each push or comment once and limits other actions to
      // contributions on specific targets, such as issues and merge requests.
      if (
        event.push_data ||
        event.action_name === "commented" ||
        (event.target_type && contributionTargets.has(event.target_type) &&
          contributionActions.has(event.action_name))
      ) {
        const day = event.created_at.slice(0, 10);
        counts.set(day, (counts.get(day) ?? 0) + 1);
      }
    }

    page = response.headers.get("X-Next-Page") ?? "";
  }

  return counts;
}

export async function loadContributions() {
  const signal = AbortSignal.timeout(10_000);
  const [github, gitlab] = await Promise.allSettled([
    fetchGitHub(signal),
    fetchGitLab(signal),
  ]);

  const days = new Map<string, Activity>();
  if (github.status === "fulfilled") {
    for (const activity of github.value) days.set(activity.date, activity);
  }
  if (gitlab.status === "fulfilled") {
    for (const [date, gitlabCount] of gitlab.value) {
      const count = (days.get(date)?.count ?? 0) + gitlabCount;
      days.set(date, { date, count, level: Math.min(4, Math.ceil(count / 9)) });
    }
  }

  return {
    data: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
    githubAvailable: github.status === "fulfilled",
    gitlabAvailable: gitlab.status === "fulfilled",
  };
}

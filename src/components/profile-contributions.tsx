import { use } from "react"
import { format, parseISO } from "date-fns"

import { cn } from "@/lib/utils"
import { Spinner } from "@/components/ui/spinner"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { loadContributions } from "@/lib/contributions"
import {
  ContributionGraph,
  ContributionGraphBlock,
  ContributionGraphCalendar,
  ContributionGraphFooter,
  ContributionGraphLegend,
  ContributionGraphTotalCount,
} from "@/components/contribution-graph"

export function ProfileContributions({
  contributions,
  githubProfileUrl,
  className,
}: {
  contributions: ReturnType<typeof loadContributions>
  githubProfileUrl: string
  className?: string
}) {
  const { data, githubAvailable, gitlabAvailable } = use(contributions)
  if (data.length === 0) {
    return <p className={cn("text-muted-foreground", className)}>Contributions unavailable.</p>
  }

  return (
    <ContributionGraph
      className={cn("mx-auto py-2", className)}
      data={data}
      blockSize={11}
      blockMargin={3}
      blockRadius={2}
    >
      <ContributionGraphCalendar
        className="no-scrollbar px-2"
        ref={(element) =>
          element?.scrollTo({ left: element.scrollWidth })
        }
        title="Contributions"
      >
        {({ activity, dayIndex, weekIndex }) => (
          <Tooltip>
            <TooltipTrigger render={<g />}><ContributionGraphBlock
                                        activity={activity}
                                        dayIndex={dayIndex}
                                        weekIndex={weekIndex}
                                      /></TooltipTrigger>
            <TooltipContent className="font-sans">
              <p>
                {activity.count} contribution{activity.count !== 1 ? "s" : null}{" "}
                on {format(parseISO(activity.date), "dd.MM.yyyy")}
              </p>
            </TooltipContent>
          </Tooltip>
        )}
      </ContributionGraphCalendar>

      <ContributionGraphFooter className="px-2">
        <ContributionGraphTotalCount>
          {({ totalCount }) => (
            <div className="whitespace-normal text-muted-foreground">
              {totalCount.toLocaleString("en")} contributions in the past year on{" "}
              {githubAvailable && (
                <a
                  className="text-foreground link-underline"
                  href={githubProfileUrl}
                  target="_blank"
                  rel="noopener"
                >
                  GitHub
                </a>
              )}
              {githubAvailable && gitlabAvailable && " and "}
              {gitlabAvailable && (
                <a
                  className="text-foreground link-underline"
                  href="https://gitlab.eshayat.com/eshayat"
                  target="_blank"
                  rel="noopener"
                >
                  GitLab
                </a>
              )}
              .
            </div>
          )}
        </ContributionGraphTotalCount>

        <ContributionGraphLegend />
      </ContributionGraphFooter>
    </ContributionGraph>
  )
}

export function ProfileContributionsFallback() {
  return (
    <div className="flex h-40.5 w-full items-center justify-center">
      <Spinner className="text-muted-foreground" />
    </div>
  )
}

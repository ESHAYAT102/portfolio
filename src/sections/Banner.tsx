import { Suspense, useEffect, useState, type CSSProperties } from "react";

import {
  GitHubContributions,
  GitHubContributionsFallback,
} from "@/components/github-contributions";
import LocationTooltip from "@/components/LocationTooltip";
import type { Activity } from "@/components/contribution-graph";

const githubContributions = fetch(
  "https://github-contributions-api.jogruber.de/v4/ESHAYAT102?y=last",
)
  .then(async (response) =>
    response.ok
      ? (((await response.json()) as { contributions?: Activity[] })
          .contributions ?? [])
      : [],
  )
  .catch(() => []);

const tooltipBaseClass =
  "absolute bottom-full mb-2 w-max max-w-[calc(100vw-2rem)] px-3 py-2 bg-ctp-surface0/80 backdrop-blur-sm text-ctp-text text-sm opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none max-[759px]:fixed max-[759px]:!bottom-auto max-[759px]:z-50";

const tooltipAlignmentClass = {
  center: "left-1/2 -translate-x-1/2",
  left: "left-0",
  right: "right-0",
};

const tooltipButtonClass =
  "relative group inline cursor-pointer border-0 bg-transparent p-0 font-[inherit] text-ctp-text";

type TooltipAlignment = keyof typeof tooltipAlignmentClass;
type TooltipPosition = {
  left: number;
  top: number;
};

function isTouchLikeDevice() {
  return window.matchMedia("(hover: none), (pointer: coarse)").matches;
}

export default function Banner() {
  const currentYear = new Date().getFullYear();
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const [tooltipAlignments, setTooltipAlignments] = useState<
    Record<string, TooltipAlignment>
  >({});
  const [tooltipPositions, setTooltipPositions] = useState<
    Record<string, TooltipPosition>
  >({});

  useEffect(() => {
    if (!activeTooltip || !isTouchLikeDevice()) return;

    function closeTooltipOnOutsideTap(event: PointerEvent) {
      const target = event.target;

      if (
        target instanceof Element &&
        target.closest("[data-tooltip-trigger]")
      ) {
        return;
      }

      setActiveTooltip(null);
    }

    document.addEventListener("pointerdown", closeTooltipOnOutsideTap);

    return () => {
      document.removeEventListener("pointerdown", closeTooltipOnOutsideTap);
    };
  }, [activeTooltip]);

  function updateTooltipAlignment(id: string, trigger: HTMLElement) {
    const rect = trigger.getBoundingClientRect();
    const triggerCenter = rect.left + rect.width / 2;
    const edgePadding = 16;
    const tooltip = trigger.querySelector<HTMLElement>(
      "[data-tooltip-content]",
    );
    const tooltipWidth = Math.min(
      tooltip?.offsetWidth || window.innerWidth - edgePadding * 2,
      window.innerWidth - edgePadding * 2,
    );
    let alignment: TooltipAlignment = "center";

    if (triggerCenter - tooltipWidth / 2 < edgePadding) {
      alignment = "left";
    } else if (
      triggerCenter + tooltipWidth / 2 >
      window.innerWidth - edgePadding
    ) {
      alignment = "right";
    }

    setTooltipAlignments((current) => ({ ...current, [id]: alignment }));

    const mobileLeft = Math.min(
      Math.max(triggerCenter - tooltipWidth / 2, edgePadding),
      window.innerWidth - tooltipWidth - edgePadding,
    );

    setTooltipPositions((current) => ({
      ...current,
      [id]: {
        left: mobileLeft,
        top: Math.max(rect.top - 8, edgePadding),
      },
    }));
  }

  function getTooltipClass(id: string) {
    return `${tooltipBaseClass} ${
      tooltipAlignmentClass[tooltipAlignments[id] ?? "center"]
    } ${activeTooltip === id ? "opacity-100" : ""}`;
  }

  function getTooltipStyle(id: string): CSSProperties | undefined {
    const position = tooltipPositions[id];

    if (!position || !isTouchLikeDevice()) return undefined;

    return {
      left: position.left,
      top: position.top,
      width: "max-content",
      maxWidth: "calc(100vw - 2rem)",
      transform: "translateY(-100%)",
    };
  }

  function showTooltipOnTouch(
    id: string,
    event: React.MouseEvent<HTMLElement>,
    hasLink = false,
  ) {
    updateTooltipAlignment(id, event.currentTarget);

    if (!isTouchLikeDevice()) return;

    if (hasLink && activeTooltip === id) return;

    event.preventDefault();
    setActiveTooltip((current) => (current === id ? null : id));
  }

  return (
    <div>
      <div className="w-screen min-[1000px]:w-full flex justify-center align-middle items-center">
        <div className="mx-0 min-w-0 min-[1000px]:mx-30 min-[1600px]:mx-38 w-full border-b border-l-0 min-[1000px]:border-l border-r-0 min-[1000px]:border-r border-ctp-surface1">
          <div className="min-w-0 px-4 min-[1000px]:px-20 pt-10 pb-20 min-[760px]:py-20">
            <div>
              <p>
                <span className="text-ctp-subtext0">Linux nerd</span> &&{" "}
                <span className="text-ctp-subtext0">Developer</span> &&{" "}
                <span className="text-ctp-subtext0">Designer</span>
              </p>
            </div>
            <div>
              <h1 className="text-3xl font-semibold mt-10">
                Hi there!
                <br /> I'm{" "}
                <button
                  className={`underline ${tooltipButtonClass}`}
                  type="button"
                  data-tooltip-trigger
                  onClick={(event) => showTooltipOnTouch("eshayat", event)}
                  onMouseEnter={(event) =>
                    updateTooltipAlignment("eshayat", event.currentTarget)
                  }
                >
                  Eshayat
                  <span
                    className={getTooltipClass("eshayat")}
                    style={getTooltipStyle("eshayat")}
                    data-tooltip-content
                  >
                    Eshayat Al-Wasiu
                  </span>
                </button>
                .
              </h1>
            </div>
            <div>
              <p className="text-ctp-subtext0 mt-4">
                Currently maintaining personal{" "}
                <button
                  className={tooltipButtonClass}
                  type="button"
                  data-tooltip-trigger
                  onClick={(event) => showTooltipOnTouch("foss", event)}
                  onMouseEnter={(event) =>
                    updateTooltipAlignment("foss", event.currentTarget)
                  }
                >
                  FOSS
                  <span
                    className={getTooltipClass("foss")}
                    style={getTooltipStyle("foss")}
                    data-tooltip-content
                  >
                    Free and Open Source Software
                  </span>
                </button>{" "}
                projects like{" "}
                <a
                  className="text-ctp-text hover:underline active:text-ctp-subtext0 transition-colors duration-150"
                  href="https://xenon.eshayat.com"
                  target="blank"
                  data-tooltip-trigger
                  onClick={(event) => showTooltipOnTouch("xenon", event, true)}
                  onMouseEnter={(event) =>
                    updateTooltipAlignment("xenon", event.currentTarget)
                  }
                >
                  <span className="relative group">
                    <span className="text-ctp-text">Xenon</span>
                    <span
                      className={getTooltipClass("xenon")}
                      style={getTooltipStyle("xenon")}
                      data-tooltip-content
                    >
                      GitHub, but better
                    </span>
                  </span>
                </a>{" "}
                &{" "}
                <a
                  className="text-ctp-text hover:underline active:text-ctp-subtext0 transition-colors duration-150"
                  href="https://gitlab.eshayat.com/eshayat/archon"
                  target="blank"
                  data-tooltip-trigger
                  onClick={(event) => showTooltipOnTouch("archon", event, true)}
                  onMouseEnter={(event) =>
                    updateTooltipAlignment("archon", event.currentTarget)
                  }
                >
                  <span className="relative group">
                    <span className="text-ctp-text">Archon</span>
                    <span
                      className={getTooltipClass("archon")}
                      style={getTooltipStyle("archon")}
                      data-tooltip-content
                    >
                      One command to set up Omarchy
                    </span>
                  </span>
                </a>
                .
              </p>
            </div>
            <br />
            <div>
              <p className="text-ctp-subtext0">
                Hey! I'm a {currentYear - 2010}{" "}
                <button
                  className={tooltipButtonClass}
                  type="button"
                  data-tooltip-trigger
                  onClick={(event) => showTooltipOnTouch("age", event)}
                  onMouseEnter={(event) =>
                    updateTooltipAlignment("age", event.currentTarget)
                  }
                >
                  y/o
                  <span
                    className={getTooltipClass("age")}
                    style={getTooltipStyle("age")}
                    data-tooltip-content
                  >
                    years old
                  </span>
                </button>{" "}
                programmer and Linux nerd based in <LocationTooltip />.
                Computers have fascinated me for as long as I can remember.
                Like,{" "}
                <button
                  className={tooltipButtonClass}
                  type="button"
                  data-tooltip-trigger
                  onClick={(event) => showTooltipOnTouch("wdym", event)}
                  onMouseEnter={(event) =>
                    updateTooltipAlignment("wdym", event.currentTarget)
                  }
                >
                  wdym
                  <span
                    className={getTooltipClass("wdym")}
                    style={getTooltipStyle("wdym")}
                    data-tooltip-content
                  >
                    what do you mean
                  </span>
                </button>{" "}
                I can tell a box made of metal what to do and it just... does
                it? Before code, there was MS Paint; years of drawing as a kid
                probably shaped my eye for design. That same curiosity
                eventually turned into programming. These days, most of my time
                goes into building tools for the developer community and maybe
                making the world a better place,{" "}
                <button
                  className={tooltipButtonClass}
                  type="button"
                  data-tooltip-trigger
                  onClick={(event) => showTooltipOnTouch("ig", event)}
                  onMouseEnter={(event) =>
                    updateTooltipAlignment("ig", event.currentTarget)
                  }
                >
                  ig
                  <span
                    className={getTooltipClass("ig")}
                    style={getTooltipStyle("ig")}
                    data-tooltip-content
                  >
                    I guess
                  </span>
                </button>{" "}
                :)
              </p>
            </div>
            <br />
            <div>
              <p className="text-ctp-subtext0">
                I use Arch{" "}
                <button
                  className={tooltipButtonClass}
                  type="button"
                  data-tooltip-trigger
                  onClick={(event) => showTooltipOnTouch("btw", event)}
                  onMouseEnter={(event) =>
                    updateTooltipAlignment("btw", event.currentTarget)
                  }
                >
                  btw
                  <span
                    className={getTooltipClass("btw")}
                    style={getTooltipStyle("btw")}
                    data-tooltip-content
                  >
                    by the way
                  </span>
                </button>
                ...
              </p>
            </div>
            <div>
              <Suspense fallback={<GitHubContributionsFallback />}>
                <GitHubContributions
                  className="mt-12 min-w-0 w-full"
                  contributions={githubContributions}
                  githubProfileUrl="https://gitlab.eshayat.com/eshayat"
                />
              </Suspense>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

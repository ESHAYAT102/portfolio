import { FluidItem } from "@/components/FluidItem";

export default function OpenSource() {
  const contributions = [
    {
      name: "Better Horizon",
      description: "The Horizon launcher for Minecraft, but better",
      link: "https://gitlab.eshayat.com/eshayat/better-horizon",
    },
    {
      name: "Confetti",
      description: "Raycast style confetti for Omarchy",
      link: "https://gitlab.eshayat.com/eshayat/confetti-omarchy-plugin",
    },
    {
      name: "AJAZZ Keyboard",
      description: "AJAZZ keyboard driver for Omarchy",
      link: "https://gitlab.eshayat.com/eshayat/ajazz-keyboard-omarchy-plugin",
    },
    {
      name: "Notification Center",
      description: "Notification center in the Omarchy menu bar",
      link: "https://gitlab.eshayat.com/eshayat/notification-center-omarchy-plugin",
    },
    {
      name: "Omicon",
      description: "Change your app icons on Omarchy",
      link: "https://gitlab.eshayat.com/eshayat/omicon-omarchy-plugin",
    },
    {
      name: "Orbit",
      description: "Talk to your AI agent in a fun way on Omarchy",
      link: "https://gitlab.eshayat.com/eshayat/orbit-omarchy-plugin",
    },
    {
      name: "OmaWispr",
      description: "Minimal HUD for Voxtype on Omarchy",
      link: "https://gitlab.eshayat.com/eshayat/omawispr-omarchy-plugin",
    },
    {
      name: "Vicinae Confetti Extension",
      description: "Confetti extension for Vicinae",
      link: "https://gitlab.eshayat.com/eshayat/vicinae-confetti-extension",
    },
    {
      name: "Vicinae Codex Extension",
      description: "Codex extension for Vicinae",
      link: "https://gitlab.eshayat.com/eshayat/vicinae-codex-extension",
    },
    {
      name: "Catppuccin theme",
      description: "Sleek Catppuccin mocha theme for Omarchy",
      link: "https://gitlab.eshayat.com/eshayat/omarchy-catppuccin-mocha-theme",
    },
  ];

  return (
    <div className="w-screen min-[1000px]:w-full flex justify-center align-middle items-center">
      <div className="mx-0 min-[1000px]:mx-30 min-[1600px]:mx-38 w-full border-b border-l-0 min-[1000px]:border-l border-r-0 min-[1000px]:border-r border-ctp-surface1">
        <div className="px-4 min-[1000px]:px-20 py-20">
          <div>
            <p className="font-bold">Open Source Contributions</p>
          </div>
          <div className="mt-12">
            {contributions.map((contribution, index) => (
              <FluidItem
                key={contribution.name}
                className={`${index === 0 ? "border" : "border-x border-b"} border-ctp-surface1 p-8 hover:bg-ctp-surface0/60 transition-colors duration-150`}
              >
                <div className="flex">
                  <p className="text-ctp-subtext0">
                    [<span className="text-2xl relative top-2">*</span>]
                  </p>
                  <p className="pt-1.5 pl-4 text-ctp-subtext0">
                    <a
                      className="text-ctp-text hover:underline active:text-ctp-subtext0 transition-colors duration-150"
                      href={contribution.link}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {contribution.name}
                    </a>{" "}
                    — {contribution.description}
                  </p>
                </div>
              </FluidItem>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

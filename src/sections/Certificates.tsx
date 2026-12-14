import { FluidItem } from "@/components/FluidItem";
import { useEffect, useState } from "react";

const imageClass =
  "select-none block w-full h-auto max-w-full object-contain grayscale opacity-70 transition-[filter,opacity] duration-150 [@media(hover:hover)_and_(pointer:fine)]:group-hover:grayscale-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100";

const threeColumnSizes =
  "(min-width: 1600px) calc((100vw - 512px) / 3), (min-width: 1000px) calc((100vw - 448px) / 3), (min-width: 760px) calc((100vw - 80px) / 3), calc(100vw - 32px)";
const twoColumnSizes =
  "(min-width: 1296px) 436px, (min-width: 1000px) calc((100vw - 424px) / 2), (min-width: 928px) 436px, (min-width: 760px) calc((100vw - 56px) / 2), calc(100vw - 32px)";

function isTouchLikeDevice() {
  return window.matchMedia("(hover: none), (pointer: coarse)").matches;
}

const featuredCertificates = [
  {
    id: "cert6",
    alt: "Boot.dev certificate for AI Coding with OpenCode",
    widths: [640, 900],
  },
  {
    id: "cert7",
    alt: "Boot.dev certificate for Learn Git",
    widths: [640, 900],
  },
  {
    id: "cert5",
    alt: "Picture of a certificate by Boot.dev for Learn Linux",
  },
];

const landscapeCertificates = [
  { id: "cert1", alt: "Picture of a certificate by Programming Hero" },
  { id: "cert2", alt: "Picture of a certificate by Codingal" },
];

const portraitCertificates = [
  { id: "cert3", alt: "Picture of a certificate by Codingal" },
  { id: "cert4", alt: "Picture of a certificate by Codingal" },
];

function CertificateImage({
  id,
  alt,
  sizes,
  widths = [640, 960, 1440],
  active,
  backgroundLoad,
  onClick,
}: {
  id: string;
  alt: string;
  sizes: string;
  widths?: number[];
  active: boolean;
  backgroundLoad: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className="group block w-full p-0 text-left"
      onClick={onClick}
    >
      <picture>
        <source
          type="image/webp"
          srcSet={widths.map((width) => `certs/${id}-${width}.webp ${width}w`).join(", ")}
          sizes={sizes}
        />
        <img
          className={`${imageClass} ${active ? "grayscale-0 opacity-100" : ""}`}
          src={`${id}.png`}
          alt={alt}
          loading={backgroundLoad ? "eager" : "lazy"}
          fetchPriority={backgroundLoad ? "low" : undefined}
          decoding="async"
        />
      </picture>
    </button>
  );
}

export default function Banner() {
  const [backgroundLoad, setBackgroundLoad] = useState(false);
  const [activeCertificate, setActiveCertificate] = useState<string | null>(
    null,
  );

  useEffect(() => {
    const loadCertificates = () => setBackgroundLoad(true);
    if (document.readyState === "complete") loadCertificates();
    else window.addEventListener("load", loadCertificates, { once: true });
    return () => window.removeEventListener("load", loadCertificates);
  }, []);

  useEffect(() => {
    if (!isTouchLikeDevice()) return;

    function closeOnOutsideTap(event: PointerEvent) {
      const target = event.target;

      if (target instanceof Element && target.closest("[data-certificate]")) {
        return;
      }

      setActiveCertificate(null);
    }

    document.addEventListener("pointerdown", closeOnOutsideTap);

    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideTap);
    };
  }, []);

  function toggleCertificate(id: string) {
    if (!isTouchLikeDevice()) return;

    setActiveCertificate((current) => (current === id ? null : id));
  }

  return (
    <div>
      <div className="w-screen min-[1000px]:w-full flex justify-center align-middle items-center">
        <div className="mx-0 min-[1000px]:mx-30 min-[1600px]:mx-38 w-full border-b border-l-0 min-[1000px]:border-l border-r-0 min-[1000px]:border-r border-ctp-surface1">
          <div className="px-4 min-[1000px]:px-20 py-20">
            <div><p className="mb-12 font-bold">Certificates</p></div>
            <div className="grid grid-cols-1 min-[760px]:grid-cols-3 gap-6 w-full items-end">
              {featuredCertificates.map((cert) => (
                <FluidItem key={cert.id} data-certificate className="min-w-0">
                  <CertificateImage
                    id={cert.id}
                    alt={cert.alt}
                    sizes={threeColumnSizes}
                    widths={cert.widths}
                    active={activeCertificate === cert.id}
                    backgroundLoad={backgroundLoad}
                    onClick={() => toggleCertificate(cert.id)}
                  />
                </FluidItem>
              ))}
            </div>
            {[landscapeCertificates, portraitCertificates].map((row) => (
              <div key={row[0].id} className="grid grid-cols-1 min-[760px]:grid-cols-2 gap-6 w-full max-w-4xl mx-auto mt-6 items-center">
                {row.map((cert) => (
                  <FluidItem key={cert.id} data-certificate className="min-w-0">
                    <CertificateImage
                      id={cert.id}
                      alt={cert.alt}
                      sizes={twoColumnSizes}
                      active={activeCertificate === cert.id}
                      backgroundLoad={backgroundLoad}
                      onClick={() => toggleCertificate(cert.id)}
                    />
                  </FluidItem>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

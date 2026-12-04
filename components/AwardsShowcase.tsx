"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import catalogData from "@/data/video-catalog.json";
import { mediaUrl } from "@/lib/media-url";
import ResilientVideo from "@/components/ResilientVideo";

type AwardWork = {
  id: string;
  src: string;
  poster: string;
  youtubeId?: string;
  title: string;
  status: string | null;
  orientation: "landscape" | "portrait" | "square";
  duration: number;
};

const catalog = catalogData as AwardWork[];

function AwardPreview({ work }: { work: AwardWork }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  const play = () => {
    const video = videoRef.current;
    if (!video) return;
    video.load();
    void video.play().catch(() => undefined);
  };

  const stop = () => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.currentTime = 0;
  };

  if (!work.src) {
    return <img src={work.poster} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />;
  }

  return (
    <video
      ref={videoRef}
      src={mediaUrl(work.src)}
      poster={work.poster}
      muted
      loop
      playsInline
      preload="metadata"
      onPointerEnter={play}
      onPointerLeave={stop}
    />
  );
}

export default function AwardsShowcase() {
  const winners = useMemo(
    () => catalog.filter((item) => item.status === "수상작").slice(0, 6),
    [],
  );
  const editorialSets = useMemo(() => {
    const verticalWorks = winners.filter(
      (work) => work.orientation === "portrait",
    );
    const wideWorks = winners.filter(
      (work) => work.orientation !== "portrait",
    );

    return verticalWorks.map((vertical, index) => ({
      vertical,
      wide: wideWorks.slice(index * 2, index * 2 + 2),
    }));
  }, [winners]);
  const [selected, setSelected] = useState<AwardWork | null>(null);

  useEffect(() => {
    if (!selected) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
    };
    document.body.classList.add("has-video-modal");
    window.addEventListener("keydown", close);
    return () => {
      document.body.classList.remove("has-video-modal");
      window.removeEventListener("keydown", close);
    };
  }, [selected]);

  return (
    <>
      <section id="awards" className="awardsShowcaseReact" data-cursor-contrast="light">
        <div className="awardsIntroStage" data-awards-intro-stage>
          <header className="awardsIntroScene" data-awards-intro-scene>
            <div>
              <small>04 / P LAB 교육생 공모전 작품</small>
              <h2>NEXT<br />VOICES.</h2>
              <p>새로운 시선이 다음 장면을 만듭니다.</p>
            </div>
            <b>SCROLL TO REVEAL ↓</b>
          </header>
        </div>

        <div
          className="awardsRail"
          aria-label="P LAB 교육생 수상작"
          onWheel={(event) => {
            if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
              event.currentTarget.scrollLeft += event.deltaY;
              event.preventDefault();
            }
          }}
        >
          {editorialSets.map((set) => (
            <section className="awardsMagazineSet" key={set.vertical.id}>
              <div className="awardsFormatColumn is-vertical">
                <header>
                  <span>01 / VERTICAL FORMAT</span>
                  <strong>PORTRAIT / 9:16</strong>
                </header>
                <div className="awardsFormWorks">
                  {[set.vertical].map((work) => {
                    const winnerIndex = winners.findIndex(
                      (winner) => winner.id === work.id,
                    );
                    return (
                      <button
                        className={`awardWorkCard is-${work.orientation}`}
                        key={work.id}
                        onClick={() => setSelected(work)}
                        type="button"
                      >
                        <span className="awardWorkMedia">
                          <AwardPreview work={work} />
                          <i>PLAY</i>
                          <b>{String(winnerIndex + 1).padStart(2, "0")}</b>
                        </span>
                        <span className="awardWorkMeta">
                          <strong>{work.title}</strong>
                          <small>P LAB 교육생 수상작</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="awardsFormatColumn is-wide">
                <header>
                  <span>02 / WIDE FORMAT</span>
                  <strong>LANDSCAPE / 16:9</strong>
                </header>
                <div className="awardsFormWorks">
                  {set.wide.map((work) => {
                  const winnerIndex = winners.findIndex(
                    (winner) => winner.id === work.id,
                  );
                  return (
                    <button
                      className={`awardWorkCard is-${work.orientation}`}
                      key={work.id}
                      onClick={() => setSelected(work)}
                      type="button"
                    >
                      <span className="awardWorkMedia">
                        <AwardPreview work={work} />
                        <i>PLAY</i>
                        <b>{String(winnerIndex + 1).padStart(2, "0")}</b>
                      </span>
                      <span className="awardWorkMeta">
                        <strong>{work.title}</strong>
                        <small>P LAB 교육생 수상작</small>
                      </span>
                    </button>
                  );
                  })}
                </div>
              </div>
            </section>
          ))}
          <Link
            className="awardsRailMore"
            href="/awards/?status=수상작"
          >
            <span>수상작 전체 보기</span>
            <b>↗</b>
          </Link>
        </div>
        <div className="awardsRailHint">SCROLL HORIZONTALLY →</div>
        <footer className="awardsShowcaseFooter" id="awards-links">
          <p>P LAB 교육 과정에서 완성된 작품들의 출품과 수상 기록입니다.</p>
          <nav aria-label="P LAB 공모전 전체 작품">
            <Link href="/awards/?status=출품작">
              <small>01 / SUBMISSIONS</small>
              <strong>출품작</strong>
              <b>VIEW ALL ↗</b>
            </Link>
            <Link href="/awards/?status=수상작">
              <small>02 / WINNERS</small>
              <strong>수상작</strong>
              <b>VIEW ALL ↗</b>
            </Link>
          </nav>
        </footer>
      </section>

      {selected && (
        <div
          className="videoModal"
          role="dialog"
          aria-modal="true"
          aria-label={`${selected.title} 영상 재생`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelected(null);
          }}
        >
          <button
            className="videoModalClose"
            onClick={() => setSelected(null)}
            type="button"
          >
            닫기 ×
          </button>
          <div className={`videoModalFrame is-${selected.orientation}`}>
            <ResilientVideo
              src={mediaUrl(selected.src)}
              poster={selected.poster}
              youtubeId={selected.youtubeId}
              orientation={selected.orientation}
              title={selected.title}
              controls
              autoPlay
              playsInline
            />
            <footer>
              <strong>{selected.title}</strong>
              <span>P LAB 교육생 수상작</span>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}

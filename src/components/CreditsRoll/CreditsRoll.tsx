import { FC, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import styled from "styled-components";
import { CloseOutlined, PauseOutlined, CaretRightOutlined, ReloadOutlined } from "@ant-design/icons";
import { CreditsScene } from "./Scene";
import { CREDITS, EPILOGUE, EPILOGUE_START, FINALE_START, PHOTO_URLS, ROLL_END, ROLL_START, STANZA_DUR, TOTAL, segmentAt, smooth, window01 } from "./timeline";

// 製作名單: 全螢幕播放, 3D 雲海 + 團隊照片, 名單在右側往上捲
// 空白鍵暫停, ← → 跳 10 秒, Esc 離開

const SERIF = `"Noto Serif TC", "Noto Serif CJK TC", "Songti TC", Georgia, "Times New Roman", serif`;

const Root = styled.div`
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: #000;
  color: #fbf4e6;
  font-family: ${SERIF};
  user-select: none;
  cursor: none;
  &.show-ui {
    cursor: default;
  }
  &.show-ui .ui {
    opacity: 1;
  }
`;

const Layer = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
`;

/* 暖色調 + 暗角 */
const Grade = styled(Layer)`
  background: radial-gradient(ellipse at 45% 50%, transparent 52%, rgba(10, 6, 2, 0.55) 100%);
  &::after {
    content: "";
    position: absolute;
    inset: 0;
    background: #ffb36b;
    mix-blend-mode: soft-light;
    opacity: 0.16;
  }
`;

const Bars = styled(Layer)`
  &::before,
  &::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    height: 6vh;
    background: #000;
  }
  &::before {
    top: 0;
  }
  &::after {
    bottom: 0;
  }
`;

const RollViewport = styled.div`
  position: absolute;
  top: 6vh;
  bottom: 6vh;
  right: 0;
  width: 30%;
  overflow: hidden;
  pointer-events: none;
  background: linear-gradient(to left, rgba(0, 0, 0, 0.42), rgba(0, 0, 0, 0.18) 70%, transparent);
  mask-image: linear-gradient(to bottom, transparent 0, #000 14%, #000 86%, transparent 100%);
`;

const Roll = styled.div`
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  text-align: center;
  will-change: transform;
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.6);

  .title {
    font-size: clamp(34px, 3.4vw, 56px);
    letter-spacing: 0.32em;
    margin-right: -0.32em;
    font-weight: 600;
  }
  .title-sub {
    font-size: clamp(14px, 1.2vw, 20px);
    letter-spacing: 0.5em;
    margin-right: -0.5em;
    color: #e9cb8f;
    margin-top: 6px;
  }
  .heading {
    font-size: clamp(13px, 1vw, 17px);
    letter-spacing: 0.4em;
    margin-right: -0.4em;
    color: #e9cb8f;
    text-transform: uppercase;
    margin: 0 0 34px;
  }
  .heading::after {
    content: "";
    display: block;
    width: 40px;
    height: 1px;
    margin: 14px auto 0;
    background: rgba(233, 203, 143, 0.7);
  }
  .name {
    font-size: clamp(22px, 1.9vw, 32px);
    letter-spacing: 0.12em;
    margin-bottom: 30px;
  }
  .line {
    font-size: clamp(14px, 1.15vw, 19px);
    letter-spacing: 0.18em;
    color: #f1e3c8;
    font-style: italic;
  }
  .gap {
    height: 150px;
  }
`;

const Center = styled.div`
  position: absolute;
  left: 0;
  right: 0;
  text-align: center;
  pointer-events: none;
  opacity: 0;
  text-shadow: 0 2px 18px rgba(0, 0, 0, 0.55);
`;

const Caption = styled.div`
  position: absolute;
  left: 6%;
  bottom: calc(6vh + 22px);
  font-size: clamp(13px, 1vw, 16px);
  letter-spacing: 0.35em;
  color: #f3e6cc;
  opacity: 0;
  pointer-events: none;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.7);
`;

const Ui = styled.div`
  position: absolute;
  top: calc(6vh + 14px);
  left: 18px;
  display: flex;
  gap: 8px;
  align-items: center;
  opacity: 0;
  transition: opacity 0.4s;
  font-family: system-ui, sans-serif;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);

  button {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    border: 1px solid rgba(255, 255, 255, 0.35);
    background: rgba(0, 0, 0, 0.35);
    color: #fff;
    cursor: pointer;
    display: grid;
    place-items: center;
  }
  button:hover {
    background: rgba(255, 255, 255, 0.15);
  }
`;

const EndScreen = styled.div`
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-family: system-ui, sans-serif;
  .actions {
    display: flex;
    gap: 14px;
  }
  button {
    padding: 10px 22px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.4);
    background: transparent;
    color: #fff;
    font-size: 15px;
    cursor: pointer;
    display: inline-flex;
    gap: 8px;
    align-items: center;
  }
  button:hover {
    background: rgba(255, 255, 255, 0.12);
  }
`;

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

const useTextures = () => {
  const [textures, setTextures] = useState<Map<string, THREE.Texture | null> | null>(null);
  useEffect(() => {
    let alive = true;
    const loader = new THREE.TextureLoader();
    const made: THREE.Texture[] = [];
    Promise.allSettled(PHOTO_URLS.map((u) => loader.loadAsync(u))).then((rs) => {
      const m = new Map<string, THREE.Texture | null>();
      rs.forEach((r, i) => {
        if (r.status === "fulfilled") {
          r.value.colorSpace = THREE.SRGBColorSpace;
          r.value.anisotropy = 8;
          made.push(r.value);
          m.set(PHOTO_URLS[i], r.value);
        } else m.set(PHOTO_URLS[i], null);
      });
      if (alive) setTextures(m);
    });
    return () => {
      alive = false;
      made.forEach((t) => t.dispose());
    };
  }, []);
  return textures;
};

type Props = {
  onClose: () => void;
  /** 從第幾秒開始 (預覽用) */
  startAt?: number;
};

const CreditsRoll: FC<Props> = ({ onClose, startAt = 0 }) => {
  const textures = useTextures();
  const timeRef = useRef(startAt);
  const pausedRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const [ended, setEnded] = useState(false);
  const [showUi, setShowUi] = useState(true);
  const uiTimer = useRef<number | undefined>(undefined);

  const rollVp = useRef<HTMLDivElement>(null);
  const roll = useRef<HTMLDivElement>(null);
  const opening = useRef<HTMLDivElement>(null);
  const caption = useRef<HTMLDivElement>(null);
  const thanks = useRef<HTMLDivElement>(null);
  const thanks2 = useRef<HTMLDivElement>(null);
  const black = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const lastCaption = useRef<string>("");
  const stanzas = useRef<(HTMLDivElement | null)[]>([]);

  const togglePause = useCallback(() => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
  }, []);
  const replay = useCallback(() => {
    timeRef.current = 0;
    pausedRef.current = false;
    setPaused(false);
    setEnded(false);
  }, []);
  const seek = useCallback((d: number) => {
    timeRef.current = Math.max(0, Math.min(TOTAL - 0.01, timeRef.current + d));
    setEnded(false);
  }, []);

  const poke = useCallback(() => {
    setShowUi(true);
    window.clearTimeout(uiTimer.current);
    uiTimer.current = window.setTimeout(() => setShowUi(false), 2200);
  }, []);
  useEffect(() => {
    poke();
    return () => window.clearTimeout(uiTimer.current);
  }, [poke]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === " ") {
        e.preventDefault();
        togglePause();
        poke();
      } else if (e.key === "ArrowRight") seek(10);
      else if (e.key === "ArrowLeft") seek(-10);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, togglePause, seek, poke]);

  const onTick = useCallback((t: number) => {
    // 名單捲動
    if (roll.current && rollVp.current) {
      const vh = rollVp.current.clientHeight;
      const ch = roll.current.scrollHeight;
      const p = Math.min(1, Math.max(0, (t - ROLL_START) / (ROLL_END - ROLL_START)));
      roll.current.style.transform = `translate3d(0, ${vh - p * (ch + vh)}px, 0)`;
      rollVp.current.style.opacity = String(1 - smooth((t - (EPILOGUE_START - 1)) / 1.5));
    }
    if (opening.current) opening.current.style.opacity = String(window01(t, 1.2, 8.4, 1.6));
    // 照片日期
    const seg = segmentAt(t);
    if (caption.current) {
      const text = (seg.kind === "photo" || seg.kind === "finale") && seg.caption ? seg.caption : "";
      if (text !== lastCaption.current && text) {
        caption.current.textContent = text;
        lastCaption.current = text;
      }
      caption.current.style.opacity = text && seg.kind === "photo" ? String(window01(t, seg.start + 0.8, seg.end - 0.6, 0.8)) : "0";
    }
    stanzas.current.forEach((el, i) => {
      if (!el) return;
      const a = EPILOGUE_START + 1 + i * STANZA_DUR;
      el.style.opacity = String(window01(t, a, a + STANZA_DUR - 0.6, 1.4));
    });
    if (thanks.current) thanks.current.style.opacity = String(window01(t, FINALE_START + 5, TOTAL - 2.6, 2));
    if (thanks2.current) thanks2.current.style.opacity = String(window01(t, FINALE_START + 9, TOTAL - 2.6, 2));
    // 黑場: 開頭、結尾
    if (black.current) {
      let a = 1 - smooth(t / 1.6);
      a = Math.max(a, smooth((t - (TOTAL - 2.6)) / 2.4));
      black.current.style.opacity = String(a);
    }
    if (clock.current) clock.current.textContent = `${fmt(t)} / ${fmt(TOTAL)}`;
  }, []);

  const onEnd = useCallback(() => setEnded(true), []);

  const rollBlocks = useMemo(
    () =>
      CREDITS.map((b, i) => {
        switch (b.type) {
          case "title":
            return (
              <div key={i}>
                <div className="title">{b.text}</div>
                {b.sub && <div className="title-sub">{b.sub}</div>}
              </div>
            );
          case "heading":
            return <div key={i} className="heading">{b.text}</div>;
          case "name":
            return <div key={i} className="name">{b.text}</div>;
          case "line":
            return <div key={i} className="line">{b.text}</div>;
          default:
            return <div key={i} className="gap" />;
        }
      }),
    [],
  );

  return createPortal(
    <Root className={showUi || paused || ended ? "show-ui" : ""} onMouseMove={poke} onClick={() => !ended && togglePause()}>
      {textures ? (
        <Canvas camera={{ fov: 45, near: 0.1, far: 1200, position: [0, 0.2, 0] }} dpr={[1, 1.5]} gl={{ antialias: true }}>
          <CreditsScene timeRef={timeRef} pausedRef={pausedRef} textures={textures} onTick={onTick} onEnd={onEnd} />
        </Canvas>
      ) : (
        <Center style={{ top: "48%", opacity: 0.6, fontSize: 14, letterSpacing: "0.4em" }}>LOADING</Center>
      )}
      <Grade />
      <RollViewport ref={rollVp}>
        <Roll ref={roll}>{rollBlocks}</Roll>
      </RollViewport>
      <Center ref={opening} style={{ top: "38%" }}>
        <div style={{ fontSize: "clamp(40px, 5vw, 84px)", letterSpacing: "0.4em", marginRight: "-0.4em", fontWeight: 600 }}>QAMS</div>
        <div style={{ fontSize: "clamp(14px, 1.3vw, 22px)", letterSpacing: "0.6em", marginRight: "-0.6em", color: "#ffe2a8", marginTop: 14, fontWeight: 600 }}>
          FLEET CORE · 2024 — 2026
        </div>
      </Center>
      <Caption ref={caption} />
      {EPILOGUE.map((lines, i) => (
        <Center
          key={i}
          ref={(el) => {
            stanzas.current[i] = el;
          }}
          style={{ top: "42%", lineHeight: 2.2 }}
        >
          <div style={{ fontSize: "clamp(22px, 2.1vw, 36px)", letterSpacing: "0.22em", marginRight: "-0.22em" }}>{lines[0]}</div>
          <div style={{ fontSize: "clamp(15px, 1.35vw, 22px)", letterSpacing: "0.2em", marginRight: "-0.2em", color: "#f3e2bf" }}>{lines[1]}</div>
        </Center>
      ))}
      <Center ref={thanks} style={{ bottom: "calc(6vh + 9vh)", fontSize: "clamp(28px, 2.8vw, 46px)", letterSpacing: "0.3em" }}>
        Thank you
      </Center>
      <Center ref={thanks2} style={{ bottom: "calc(6vh + 4.5vh)", fontSize: "clamp(13px, 1vw, 17px)", letterSpacing: "0.45em", color: "#f3d79c" }}>
        謝謝每一位一起走過的人 · 2026.12
      </Center>
      <Bars />
      <Layer ref={black} style={{ background: "#000", opacity: 1 }} />
      <Ui className="ui" onClick={(e) => e.stopPropagation()}>
        <button title="Esc" onClick={onClose}>
          <CloseOutlined />
        </button>
        <button title="Space" onClick={togglePause}>
          {paused ? <CaretRightOutlined /> : <PauseOutlined />}
        </button>
        <span ref={clock} />
        <span style={{ marginLeft: 8, opacity: 0.7 }}>Space 暫停 · ← → 10 秒 · Esc 離開</span>
      </Ui>
      {ended && (
        <EndScreen onClick={(e) => e.stopPropagation()}>
          <div className="actions">
            <button onClick={replay}>
              <ReloadOutlined /> 再看一次
            </button>
            <button onClick={onClose}>
              <CloseOutlined /> 關閉
            </button>
          </div>
        </EndScreen>
      )}
    </Root>,
    document.body,
  );
};

export default CreditsRoll;

import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { api } from "../api";

type State = { busy: boolean; failed: string; step: string; ready: boolean | null };

/** On the first screen until ArkOS has its video tools, once for each PC. Nobody has to wait for it: a film asked for meanwhile starts when they are there. */
export function ToolsLine() {
  const [s, setS] = useState<State>();
  const look = () => api.get<State>("/api/video-tools/setup").then(setS).catch(() => {});
  useEffect(() => { void api.get("/api/video-tools").then(look).catch(() => {}); }, []);
  useEffect(() => {
    if (s?.ready && !s.busy) return;
    const timer = window.setInterval(() => void look(), 2000);
    return () => window.clearInterval(timer);
  }, [s?.ready, s?.busy]);
  if (!s || s.ready === null && !s.busy || s.ready && !s.busy) return null;
  const get = () => void api.post("/api/video-tools/setup", {}).then(look).catch(() => {});
  return <p className="ow-tools" role="status">
    {s.busy ? <><LoaderCircle size={14} className="animate-spin" /> <span>Getting the video tools, once for this PC. {s.step && s.step + "."} You can start already.</span></>
      : s.failed ? <span>The video tools are not complete. {s.failed} <button type="button" onClick={get}>Try again</button></span>
      : <span>ArkOS needs its video tools once, about 2 GB. They come with your first film. <button type="button" onClick={get}>Get them now</button></span>}
  </p>;
}

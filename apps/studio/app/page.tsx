import { Studio } from "@/components/Studio";
import { readSpec } from "@/lib/demo";

// Spec files are edited live; always read them per request.
export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <>
      <header className="studio-header">
        <h1>Yunjing Studio</h1>
        <span className="zh">云镜 — spec editors + live preview (M5b)</span>
      </header>
      <Studio
        initialSemantic={readSpec("semantic")}
        initialDashboard={readSpec("dashboard")}
      />
    </>
  );
}

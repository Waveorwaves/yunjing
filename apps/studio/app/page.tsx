import { Preview } from "@/components/Preview";
import { demoSpecs } from "@/lib/demo";

// Spec files are edited live (M5b); always read them per request.
export const dynamic = "force-dynamic";

export default function Home() {
  const { layer, dashboard } = demoSpecs();
  return (
    <>
      <header className="studio-header">
        <h1>Yunjing Studio</h1>
        <span className="zh">云镜 — live preview (M5a)</span>
      </header>
      <main className="studio-main">
        <Preview layer={layer} dashboard={dashboard} />
      </main>
    </>
  );
}

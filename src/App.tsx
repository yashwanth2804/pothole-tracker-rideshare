import "./index.css";
import { useState } from "react";
import { ReconstructionTab } from "./components/ReconstructionTab";
import { SimulationTab } from "./components/SimulationTab";
import type { AppTab } from "./types";

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>("simulation");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur-lg">
        {/* Top accent gradient */}
        <div
          className="h-[2px]"
          style={{ background: 'linear-gradient(90deg, var(--primary) 0%, var(--brass) 40%, var(--sage) 70%, transparent 100%)' }}
        />

        <div className="mx-auto flex max-w-[1680px] items-center justify-between px-6 py-3">
          {/* Brand */}
          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-lg font-bold tracking-tight text-foreground">
              Pothole Tracker
            </h1>
            <span className="hidden text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground sm:inline">
              Simulation &amp; Reconstruction
            </span>
          </div>

          {/* Tab navigation */}
          <nav className="flex items-center gap-0.5">
            {(["simulation", "reconstruction"] as AppTab[]).map(tab => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`relative px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors ${
                  activeTab === tab ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab}
                {activeTab === tab && (
                  <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-primary" />
                )}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1680px] px-6 py-6">
        <div className="animate-fade-in" key={activeTab}>
          {activeTab === "simulation" ? <SimulationTab /> : <ReconstructionTab />}
        </div>
      </main>
    </div>
  );
}

export default App;

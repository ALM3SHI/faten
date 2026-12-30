import { Navbar } from "@/components/navbar";
import { RecordView } from "@/components/record/record-view";
import { PAGE } from "@/components/ds/layout";

/** «معدّلي» — GPA, hours, target and the analysis behind them. */
export default function RecordPage() {
  return (
    <div className="ds-page min-h-screen bg-canvas text-ink">
      <Navbar />
      <main className={PAGE}>
        <RecordView />
      </main>
    </div>
  );
}

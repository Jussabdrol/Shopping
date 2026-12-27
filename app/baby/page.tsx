import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BabyShell } from "@/components/baby/BabyShell";
import { BrandMark } from "@/components/Icon";
import { ModuleNav } from "@/components/ModuleNav";
import { getAuthMode, getSessionFromCookies } from "@/lib/auth";
import { todayInAmsterdam } from "@/lib/baby/dates";
import { loadBaby } from "@/lib/data/babyApi";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Baby · Slim Boodschappen" };

export default async function BabyPage() {
  if (getAuthMode() === "local") {
    // Demo mode has no database, and this list is meant to be shared.
    return (
      <div className="app has-module-nav">
        <header className="app-header">
          <div className="brand-row">
            <BrandMark icon="stroller" />
            <div className="brand-copy">
              <p className="eyebrow">Baby</p>
              <h1>Afstreeplijst</h1>
            </div>
          </div>
        </header>
        <main className="tab-content">
          <div className="scroll-content">
            <p className="baby-empty">
              De Baby-module werkt alleen met een database. Stel DATABASE_URL,
              APP_PASSWORD en SESSION_SECRET in om hem te gebruiken.
            </p>
          </div>
        </main>
        <ModuleNav active="baby" />
      </div>
    );
  }

  const authenticated = await getSessionFromCookies();
  if (!authenticated) {
    redirect("/login");
  }

  const initial = await loadBaby();
  return <BabyShell initial={initial} today={todayInAmsterdam()} />;
}

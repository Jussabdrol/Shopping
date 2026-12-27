import Link from "next/link";
import { Icon } from "./Icon";

export type ModuleId = "boodschappen" | "baby";

const MODULES: { id: ModuleId; href: string; label: string; icon: "bag" | "stroller" }[] = [
  { id: "boodschappen", href: "/", label: "Boodschappen", icon: "bag" },
  { id: "baby", href: "/baby", label: "Baby", icon: "stroller" },
];

/** App-level switch between the modules; the tabs inside a module stay on top. */
export function ModuleNav({ active }: { active: ModuleId }) {
  return (
    <nav className="module-nav" aria-label="Modules">
      <div className="module-nav-inner">
        {MODULES.map((m) => (
          <Link
            key={m.id}
            href={m.href}
            className={`module-link${m.id === active ? " active" : ""}`}
            aria-current={m.id === active ? "page" : undefined}
          >
            <Icon name={m.icon} width="22" height="22" />
            <span>{m.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

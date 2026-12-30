import Link from "next/link";
import { Tomato } from "./tomato";

// Pantalla de paso: conectando, sala que no existe, falta configurar...
export default function Gate({ title, children, href, action, busy = false }) {
  return (
    <section className={`gate ${busy ? "is-busy" : ""}`} role="status">
      <Tomato ripe={busy ? 0.4 : 0} />
      <h1>{title}</h1>
      <p>{children}</p>
      {href && (
        <Link href={href} className="btn btn-primary">
          {action}
        </Link>
      )}
    </section>
  );
}

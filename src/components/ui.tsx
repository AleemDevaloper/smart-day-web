import { useNavigate } from "react-router-dom";

export function MainHeading({ heading }: { heading: string }) {
  return (
    <header className="heading">
      <p className="brand">Smart Day</p>
      <h1>{heading}</h1>
    </header>
  );
}

export function Glow() {
  return <div className="glow" aria-hidden="true" />;
}

export function CardButton({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <button type="button" className="glass-card" onClick={onClick}>
      {title}
    </button>
  );
}

export function Pill({ title }: { title: string }) {
  return <div className="pill">{title}</div>;
}

export function BackButton() {
  const navigate = useNavigate();
  return (
    <button type="button" className="back" onClick={() => navigate(-1)} aria-label="Back">
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15 5 8 12l7 7" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

export function Hint({ head, para }: { head: string; para: string }) {
  return (
    <section className="hint">
      <h2>{head}</h2>
      <p>{para}</p>
    </section>
  );
}

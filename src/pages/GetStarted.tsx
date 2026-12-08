import { useNavigate } from "react-router-dom";
import { Glow, Hint, MainHeading } from "../components/ui";
import { markIntroSeen } from "../lib/storage";

export default function GetStarted() {
  const navigate = useNavigate();

  return (
    <div className="phone">
      <main className="screen intro">
        <MainHeading heading="Your Daily Task" />
        <Glow />
        <div className="intro-copy">
          <p className="lead">Your tasks are organized into sections for better focus and management.</p>
          <Hint
            head="Permanent :"
            para="Tasks that are always visible, like daily routines or reminders and they are non delete able"
          />
          <Hint head="Secondary :" para="Tasks that appear based on their schedule or context." />
          <Hint head="Other :" para="Tasks that don't fit into the above categories, like one-off events." />
          <button
            type="button"
            className="next-btn"
            onClick={() => {
              markIntroSeen();
              navigate("/login", { replace: true });
            }}
          >
            Next
          </button>
        </div>
      </main>
    </div>
  );
}

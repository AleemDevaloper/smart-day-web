import { useNavigate } from "react-router-dom";
import { CardButton, Glow, MainHeading } from "../components/ui";

export default function Home() {
  const navigate = useNavigate();

  return (
    <>
      <MainHeading heading="Your Daily Task" />
      <div className="stack">
        <Glow />
        <CardButton title="Permanent Tasks" onClick={() => navigate("/tasks/permanent")} />
        <CardButton title="Secondary Tasks" onClick={() => navigate("/tasks/secondary")} />
        <CardButton title="Other Tasks" onClick={() => navigate("/tasks/other")} />
      </div>
    </>
  );
}

import { useNavigate } from "react-router-dom";
import { CardButton, Glow, MainHeading } from "../components/ui";

export default function AddHub() {
  const navigate = useNavigate();
  return (
    <>
      <MainHeading heading="Add Your Daily Tasks" />
      <div className="stack">
        <Glow />
        <CardButton title="Add Permanent Tasks" onClick={() => navigate("/add/permanent")} />
        <CardButton title="Add Secondary Tasks" onClick={() => navigate("/add/secondary")} />
        <CardButton title="Add Other Tasks" onClick={() => navigate("/add/other")} />
      </div>
    </>
  );
}

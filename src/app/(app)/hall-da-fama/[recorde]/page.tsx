import { notFound } from "next/navigation";
import { ClassicsView, FoundersView, PersonalRecordView, TeamRecordView } from "@/components/Hall";
import { loadHallPage } from "../loadHallPage";

export default async function RecordPage({ params }: { params: Promise<{ recorde: string }> }) {
  const [{ recorde }, { hall }] = await Promise.all([params, loadHallPage()]);
  if (recorde === "classico" && hall.classics.length) return <ClassicsView hall={hall} />;
  if (recorde === "fundadores" && hall.founders) return <FoundersView hall={hall} founders={hall.founders} />;
  const personal = hall.personal.find((record) => record.id === recorde);
  if (personal) return <PersonalRecordView hall={hall} record={personal} />;
  const team = hall.team.find((record) => record.id === recorde);
  if (team) return <TeamRecordView record={team} />;
  notFound();
}

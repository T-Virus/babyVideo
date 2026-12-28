import { ParentPinGate } from "@/components/parent-pin-gate";
import BirthdayView from "./birthday-view";

export default async function BirthdayPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const sp = await searchParams;
  return (
    <ParentPinGate mode="authorize">
      <BirthdayView from={sp.from ?? "home"} />
    </ParentPinGate>
  );
}

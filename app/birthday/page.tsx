import { ParentPinGate } from "@/components/parent-pin-gate";
import BirthdayView from "./birthday-view";

export default async function BirthdayPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const sp = await searchParams;
  const onboarding = sp.from === "onboarding";
  const view = <BirthdayView from={onboarding ? "onboarding" : "settings"} />;
  // 首启设置只需生日，无需家长门禁或后台授权
  return onboarding ? view : <ParentPinGate mode="authorize">{view}</ParentPinGate>;
}

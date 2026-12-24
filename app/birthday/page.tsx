import BirthdayView from "./birthday-view";

export default async function BirthdayPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const sp = await searchParams;
  return <BirthdayView from={sp.from ?? "home"} />;
}

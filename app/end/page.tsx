import EndView from "./end-view";

export default async function EndPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const sp = await searchParams;
  return <EndView type={sp.type ?? "rest"} />;
}

import Editor from "../editor";

export default async function PaperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Editor key={id} id={id} />;
}

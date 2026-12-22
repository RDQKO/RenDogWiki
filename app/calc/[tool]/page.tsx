import { notFound } from 'next/navigation';
import { tools } from '../_lib/tools';
import Calculator from '../_parts/Calculator';
type Props = { params: Promise<{ tool: string }> };
export async function generateMetadata({ params }: Props) {
  const { tool } = await params;
  const item = tools.find((t) => t.id === tool);
  return { title: item?.title, alternates: { canonical: '/calc/' + tool } };
}
export default async function Tool({ params }: Props) {
  const { tool } = await params;
  const item = tools.find((t) => t.id === tool);
  if (!item) notFound();
  return <Calculator key={tool} item={item} />;
}

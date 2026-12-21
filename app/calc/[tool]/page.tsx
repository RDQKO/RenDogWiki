import { notFound } from 'next/navigation';
import { categoryImages } from '@/components/home/homeImages';
import Link from 'next/link';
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
  return (
    <>
      <div
        className="rc-line rc-title rc-scene"
        style={{ backgroundImage: 'url(' + categoryImages[item.art].src + ')' }}
      >
        <h1>{item.title}</h1>
        {'wiki' in item ? (
          <Link href={'/wiki?id=' + item.wiki}>관련 문서 ↗</Link>
        ) : (
          <Link href="/calc">계산기 모음</Link>
        )}
      </div>
      <Calculator key={tool} tool={tool} />
    </>
  );
}

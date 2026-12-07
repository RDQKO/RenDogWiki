// Isolated development fixture. Never loads a hosted DATABASE_URL or user data.
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import bcrypt from 'bcryptjs';
import { imageReplacementSchema } from './setup-image-replacements.mjs';
import { documentSaveRequestSchema } from './setup-document-save-requests.mjs';
import { wikiRevisionSchema } from './setup-wiki-revision-workflow.mjs';
import { accountRecoverySchema } from './setup-account-recovery.mjs';
const db = await PGlite.create({ extensions: { pg_trgm } });
await db.exec(await readFile(new URL('../tests/fixtures/wiki.sql', import.meta.url), 'utf8'));
await db.exec(imageReplacementSchema);
await db.exec(documentSaveRequestSchema);
await db.exec(wikiRevisionSchema);
await db.exec(accountRecoverySchema);
await db.exec(
  "INSERT INTO image_folders(id,name,parent_id,uploader) VALUES(1,'검증 이미지',NULL,'Writer'),(2,'무기',1,'Writer'),(3,'보관함',NULL,'Writer')",
);
await db.exec(`INSERT INTO images(id,name,folder_id,uploader,mime_type,s3_key,url,revision) VALUES
  (1,'교체 검증 이미지',1,'Writer','image/png','images/1/http-new.png','https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/1/http-new.png',1),
  (2,'다른 작성자 이미지',1,'Other','image/png','images/1/http-other.png','https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/1/http-other.png',0);
  INSERT INTO image_versions(image_id,s3_key,url,mime_type,name) VALUES
  (1,'images/1/http-old.png','https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/1/http-old.png','image/png','이전.png'),
  (1,'images/1/http-new.png','https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/1/http-new.png','image/png','현재.png');`);
await db.query('UPDATE users SET password_hash=$1', [await bcrypt.hash('LocalAudit123!', 10)]);
const content = [
  { type: 'heading-one', children: [{ text: '문서 안내' }] },
  {
    type: 'paragraph',
    children: [{ text: '로컬 검증용 문서입니다. 검색 고유키워드와 편집 저장을 확인합니다.' }],
  },
  { type: 'heading-two', children: [{ text: '추가 정보' }] },
  { type: 'paragraph', children: [{ text: '실제 운영 데이터가 포함되어 있지 않습니다.' }] },
];
for (const [id, title, path] of [
  [73, '대표 문서', '0'],
  [74, '테스트 문서', '1'],
]) {
  await db.query(
    'INSERT INTO documents(id,title,path,tags,uploader,is_featured) VALUES($1,$2,$3,$4,$5,$6)',
    [id, title, path, '테스트,안내', 'Writer', id === 73],
  );
  await db.query('INSERT INTO document_contents(document_id,content) VALUES($1,$2)', [
    id,
    JSON.stringify(content),
  ]);
}
if (process.env.AUDIT_COLLAPSIBLE_PREVIEW === '1') {
  const text = (value) => ({ type: 'paragraph', children: [{ text: value }] });
  const table = {
    type: 'table',
    children: [
      ['구분', '입장 전 확인 사항'],
      ['권장 장비', '무기와 방어구의 강화 상태를 확인하세요.'],
      ['입장 횟수', '서버에서 안내하는 초기화 기준을 확인하세요.'],
    ].map((row) => ({
      type: 'table-row',
      children: row.map((value) => ({ type: 'table-cell', children: [text(value)] })),
    })),
  };
  const preview = [
    { type: 'heading-one', children: [{ text: '던전 이용 안내' }] },
    text(
      '접기·펼치기 디자인을 검수하는 로컬 예시 문서입니다. 아래 제목을 눌러 필요한 안내를 확인해 보세요.',
    ),
    {
      type: 'collapsible',
      title: '입장 전에 확인해 주세요',
      defaultOpen: true,
      children: [
        text('처음 도전한다면 권장 장비와 입장 조건을 먼저 확인하는 것이 좋습니다.'),
        table,
        {
          type: 'collapsible',
          title: '파티를 구성할 때 참고할 사항',
          defaultOpen: false,
          children: [
            text(
              '파티원과 역할을 정하고 함께 입장 준비를 마쳐 주세요. 이 안내는 중첩된 영역의 표시를 확인하기 위한 예시입니다.',
            ),
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      title: '클리어 이후에는 어떤 보상을 받을 수 있나요?',
      defaultOpen: false,
      children: [
        text(
          '클리어 보상과 추가 보상은 던전별 안내를 확인해 주세요. 접힌 상태에서도 제목과 펼치기 동작을 구별할 수 있어야 합니다.',
        ),
      ],
    },
    {
      type: 'collapsible',
      title:
        '제목이 길어져 여러 줄로 표시되는 경우에도 내용을 빠짐없이 읽고 접기와 펼치기 버튼을 편하게 누를 수 있어야 합니다',
      defaultOpen: false,
      children: [text('긴 제목의 줄바꿈과 모바일 화면의 공간을 검수합니다.')],
    },
    text('다음 안내로 이어지는 본문입니다. 접힌 영역과 일반 문단 사이의 간격도 확인합니다.'),
  ];
  await db.query(
    "INSERT INTO documents(id,title,path,tags,uploader) VALUES(75,'접기·펼치기 디자인 검수','1','로컬검수','Writer')",
  );
  await db.query('INSERT INTO document_contents(document_id,content) VALUES(75,$1)', [
    JSON.stringify(preview),
  ]);
}
if (process.env.AUDIT_RESPONSIVE_PREVIEW === '1') {
  const { seedResponsiveFixture } = await import('./responsive-fixture.mjs');
  await seedResponsiveFixture(db);
}
await db.query(
  "SELECT setval(pg_get_serial_sequence('documents','id'),(SELECT MAX(id) FROM documents))",
);
const server = new PGLiteSocketServer({ db, maxConnections: 10, host: '127.0.0.1', port: 6543 });
await server.start();
console.log(
  'Isolated wiki fixture ready on 127.0.0.1:6543. Local test accounts: writer / other / admin / guest. Password: LocalAudit123!',
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, async () => {
    await server.stop();
    await db.close();
    process.exit(0);
  });

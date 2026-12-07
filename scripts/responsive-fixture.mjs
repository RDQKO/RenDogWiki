// Representative local-only content for checking narrow screens, without production queries.
export async function seedResponsiveFixture(db) {
  const p = text => ({ type: 'paragraph', children: [{ text }] });
  const heading = (text, type = 'heading-one') => ({ type, children: [{ text }] });
  const icon = '/images/home/icons/newcomer-guide.png';
  const banner = '/images/home/categories/guide-3ff889c6ae.webp';
  const card = (title, color = '#86b85b') => ({ title, subtitle: '입장 조건과 이용 방법을 확인하세요', url: '/wiki?id=73', iconUrl: icon, bannerUrl: banner, accentColor: color, badge: '처음이라면 여기부터!' });
  const content = [
    p('렌독 RPG에 오신 것을 환영합니다. 첫 접속부터 다음 전직을 준비할 때까지, 필요한 안내를 찾을 수 있도록 모았습니다.'),
    { type: 'info-box', infoType: 'lime', children: [p('어디서 시작할지 모르겠다면 서버에 처음 들어왔어요 → 길라잡이 → 1차 전직 중 필요한 탭 순서대로 읽으며 기본 조작과 초반 성장 방법을 익혀보세요.')] },
    { ...heading('처음 접속하셨다면'), icon: 'http://127.0.0.1:3200/images/home/icons/quest.png' },
    p('화면이 작아도 안내를 읽고 카테고리와 목차를 편하게 찾아갈 수 있어야 합니다.'),
    { type: 'banner-card-row', columns: 1, accentColor: '#86b85b', cards: [card('뉴비 가이드')], children: [{ text: '' }] },
    { type: 'banner-card-row', columns: 2, accentColor: '#86b85b', cards: [card('슬라임 빌리지'), card('데저트 빌리지', '#b483c4')], children: [{ text: '' }] },
    heading('전직과 장비 준비', 'heading-two'),
    { type: 'paragraph', children: [{ text: '작게 지정한 글씨도 읽을 수 있어야 합니다. ', fontSize: '12' }, { text: '강조된 안내 문구', fontSize: '32', bold: true }] },
    { type: 'paragraph', children: [{ text: '아주 큰 글씨로 입력한 안내도 작은 화면에서는 적절하게 표시합니다.', fontSize: '48' }] },
    { type: 'collapsible', title: '장비와 입장 조건을 자세히 확인하려면 펼쳐 보세요', defaultOpen: true, children: [p('필요한 정보만 펼쳐 읽을 수 있습니다. 긴 제목도 잘리지 않고 여러 줄로 표시됩니다.')] },
    heading('장비 비교표'),
    { type: 'table', children: [
      ['구분', '권장 레벨', '공격력', '방어력', '필요 재료', '입장 조건과 추가 설명'],
      ['초급 장비', '10', '120', '50', '강화석 10개', '길라잡이를 먼저 완료한 후 입장하세요.'],
      ['중급 장비', '30', '280', '100', '강화석 50개', '무기와 방어구의 강화 상태를 확인하세요.'],
    ].map(row => ({ type: 'table-row', children: row.map(text => ({ type: 'table-cell', children: [p(text)] })) })) },
    { type: 'weapon-card', weaponType: 'epic', name: '모험가의 검', imageUrl: '/images/home/icons/weapon.png', stats: [{ key: 'damage', label: '공격력', summary: '123', enabled: true, levels: [{ levelLabel: '기본', value: '123' }] }, { key: 'cooldown', label: '재사용 대기시간', summary: '5초', enabled: true, levels: [{ levelLabel: '기본', value: '5' }] }], children: [{ text: '' }] },
    heading('주요 아이템 시세'),
    { type: 'price-table-card', items: [
      { name: '강화석', image: '/images/home/icons/weapon.png', mode: 'block', prices: ['10,000'] },
      { name: '모험가의 검', image: '/images/home/icons/weapon.png', mode: 'epic', prices: ['12만', '20만', '30만', '40만', '50만', '60만'] },
      { name: '입장권', image: '/images/home/icons/quest.png', mode: 'cash', prices: ['5,000'] },
    ], children: [{ text: '' }] },
    ...Array.from({ length: 12 }, (_, i) => [heading(`추가 안내 ${i + 1}`, i % 2 ? 'heading-two' : 'heading-one'), p('카테고리, 목차, 위아래 이동 버튼과 자주 묻는 질문을 통해 필요한 정보를 찾아보세요. 긴 문서에서도 본문 스크롤과 안내 창의 스크롤이 각각 동작해야 합니다.')]).flat(),
  ];
  await db.query("UPDATE categories SET name='가이드',document_id=76,icon=$1 WHERE id=1", ['🐤']);
  for (const [id, name] of [[32,'가이드'],[87,'서버 안내'],[34,'컨텐츠'],[88,'성장 · 강화'],[89,'거래 · 상점'],[31,'아이템'],[27,'퀘스트'],[38,'시세표']]) {
    await db.query('INSERT INTO categories(id,name,document_id,icon,mode_tags,"order",uploader) VALUES($1,$2,76,$3,ARRAY[\'rpg\'],$4,\'Writer\')', [id, name, '📖', id]);
  }
  for (let i = 100; i < 140; i++) {
    await db.query('INSERT INTO categories(id,name,icon,mode_tags,"order",uploader) VALUES($1,$2,$3,ARRAY[\'rpg\'],$1,\'Writer\')', [i, `모험가를 위한 추가 카테고리 ${i - 99}`, '📖']);
  }
  await db.query("INSERT INTO documents(id,title,path,tags,uploader,icon,is_featured) VALUES(76,'뉴비 가이드 · 처음 접속한 모험가를 위한 안내','0','로컬검수','Writer',$1,true)", ['🐤']);
  await db.query('INSERT INTO document_contents(document_id,content) VALUES(76,$1)', [JSON.stringify(content)]);
  for (let id = 2; id <= 15; id++) await db.query("INSERT INTO faq_questions(id,title,content,tags,uploader) VALUES($1,$2,'자세한 안내입니다.',ARRAY['안내'],'Writer')", [id, `처음 이용할 때 궁금한 질문 ${id}`]);
  // Long nested labels, ordinary and themed documents exercise both navigation surfaces.
  const localIcon = 'http://127.0.0.1:3200/images/home/icons/weapon.png';
  await db.query("INSERT INTO categories(id,name,parent_id,document_id,icon,mode_tags,uploader) VALUES(201,'서버 안내',1,77,$1,ARRAY['rpg'],'Writer'),(202,'편의 기능과 이용 방법',201,78,$1,ARRAY['rpg'],'Writer')", [localIcon]);
  await db.query('UPDATE categories SET icon=$1 WHERE id=1', ['http://127.0.0.1:3200/images/home/icons/newcomer-guide.png']);
  async function document(id, title, path, special = null, value = content) {
    await db.query("INSERT INTO documents(id,title,path,special,icon,uploader) VALUES($1,$2,$3,$4,$5,'Writer')", [id,title,path,special,localIcon]);
    await db.query('INSERT INTO document_contents(document_id,content) VALUES($1,$2)', [id,JSON.stringify(value)]);
  }
  await document(77,'서버 안내','201');
  await document(78,'편의 기능과 이용 방법','202');
  await document(79,'서버에서 처음 접속한 모험가를 위한 안내','202');
  await document(80,'자주 묻는 질문','1','faq',[]);
  for (const [villageId, name] of [[2,'헬스토니아'],[3,'데저트 빌리지'],[4,'프로스트 타운'],[5,'피날리스']]) {
    await db.query("INSERT INTO village(id,name,icon,uploader) VALUES($1,$2,$3,'Writer')", [villageId,name,localIcon]);
    await db.query("INSERT INTO npc(id,name,icon,village_id,npc_type,quest,line,pictures,uploader) VALUES($1,$2,$3,$4,'quest','모험에 필요한 재료를 모아주세요.','모험가님, 환영합니다.',$5,'Writer')", [villageId+10,name+' 안내자',localIcon,villageId,JSON.stringify([banner])]);
    await document(villageId+79,name+' 퀘스트','1','quest/'+name,[]);
  }
  await db.query("INSERT INTO head_finder(id,village_id,location_x,location_y,location_z,pictures,uploader) VALUES(2,2,-2082,22,4374,$1,'Writer')", [JSON.stringify([banner])]);
  await document(91,'헬스토니아 머리찾기','1','head/헬스토니아',[]);

}

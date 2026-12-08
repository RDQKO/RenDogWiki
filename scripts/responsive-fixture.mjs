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

  // Prose, callouts and a two-column command table match ordinary reading pages.
  const marked = text => ({ type: 'paragraph', children: [{ text, fontSize: '19px' }] });
  await document(92, '모바일 문서 읽기', '1', null, [
    heading('문서에서 필요한 정보 찾기'),
    marked('검색 결과에는 문서의 제목과 함께 해당 문서가 속한 카테고리나 태그가 표시됩니다. 비슷한 이름의 문서가 여러 개라면 카테고리와 설명을 확인한 뒤 원하는 결과를 선택하세요. 검색 결과를 선택하면 해당 문서로 이동하거나 관련 답변을 확인할 수 있습니다.'),
    p(''), p(''),
    { type: 'info-box', infoType: 'info', children: [marked('검색 결과가 나타나지 않는다면 이름 전체 대신 일부만 입력하거나, 표현을 바꾸어 검색해 보세요. 예를 들어 정확한 아이템 이름이 기억나지 않는다면 아이템의 종류, 관련 컨텐츠에 포함된 단어만 입력해도 좋습니다.')] },
    heading('기본 조작과 편의 기능', 'heading-two'),
    p('SHIFT + F로 메인 메뉴를 열어 서버의 여러 기능과 이동 메뉴를 이용할 수 있습니다. 표시되는 채팅이나 게임 화면을 조정하고 싶다면 설정 관련 안내도 함께 확인하세요.'),
    { type: 'paragraph', children: [{ text: '작은 주석 ', fontSize: '12px' }, { text: '강조 안내 ', fontSize: '24px', bold: true }, { text: '큰 강조', fontSize: '48px' }] },
    heading('자주 사용하는 명령어', 'heading-three'),
    { type: 'table', children: [
      ['명령어', '설명'],
      ['/튜토리얼', '튜토리얼로 이동합니다. 기본 진행 방식을 배울 수 있습니다.'],
      ['/가이드북', '가이드북을 확인합니다.'],
      ['/길라잡이', '길라잡이 메뉴를 엽니다.'],
      ['/메뉴', '메뉴를 엽니다. 각종 편의기능을 이용할 수 있습니다.'],
      ['/던전', '가장 가까운 던전 포탈 앞으로 이동합니다.'],
      ['/마을', '가장 가까운 마을의 이동 지점으로 이동합니다.'],
      ['/명령어', '필요한 명령어를 확인합니다.'],
    ].map(row => ({ type: 'table-row', children: row.map(text => ({ type: 'table-cell', children: [marked(text)] })) })) },
    { type: 'collapsible', title: '추가 안내 펼치기', defaultOpen: true, children: [p('필요한 정보만 펼쳐 읽을 수 있습니다.')] },
    p('마지막 문단 아래에는 이동 버튼과 겹치지 않도록 여유 공간을 유지합니다.'),
  ]);

}

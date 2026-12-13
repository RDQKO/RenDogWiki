const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { makeLoader } = require('./helpers/load-ts.cjs');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url:'https://wiki.test/manage/image', pretendToBeVisual:true });
for(const key of ['window','document','HTMLElement','Element','Node','Event','MouseEvent','KeyboardEvent','File','FormData']) global[key]=dom.window[key];
Object.defineProperty(global,'navigator',{configurable:true,value:window.navigator});
global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),{act}=require('react-dom/test-utils'),{createRoot}=require('react-dom/client'),{renderToString}=require('react-dom/server');
let fetchMock,requests=[],root;
class TestURL extends URL { static createObjectURL(){return 'blob:preview';} static revokeObjectURL(){} }
const load=makeLoader({'next/navigation':{usePathname:()=>'/manage/image',useSearchParams:()=>new URLSearchParams()}},{
  window,document,HTMLElement,Element,Node,File,FormData,URL:TestURL,
  getComputedStyle:window.getComputedStyle.bind(window),fetch:(...args)=>{requests.push(args);return fetchMock(...args);},
});
const Provider=load('app/components/image/ImageReplacementProvider.tsx').default;
const {useRefreshImageReplacements}=load('app/components/image/ImageReplacementProvider.tsx');
const ManagedImage=load('app/components/common/ManagedImage.tsx').default;
const Modal=load('app/components/image/ImageReplaceModal.tsx').default;
const h=React.createElement;
const old='https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/1/old.png';
const next='https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/1/new.webp';
const nextCdn='https://d1y7k8qotewoph.cloudfront.net/images/1/new.webp';
async function mount(element){if(root)await act(async()=>root.unmount());document.body.innerHTML='<div id="root"></div>';root=createRoot(document.getElementById('root'));await act(async()=>root.render(element));}
async function click(element){assert.ok(element);await act(async()=>element.click());}
const button=text=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===text);
const json=data=>new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});
after(async()=>{if(root)await act(async()=>root.unmount());dom.window.close();});

test('one manifest updates every displayed managed image while historical previews bypass aliases',async()=>{
  requests=[];fetchMock=async()=>json({aliases:{'images/1/old.png':next}});
  const images=Array.from({length:50},(_,i)=>h(ManagedImage,{key:i,src:old+'?v=old',alt:'live',width:30,height:20}));
  images.push(h(ManagedImage,{key:'history',src:old,alt:'history',resolveReplacements:false}));
  images.push(h(ManagedImage,{key:'local',src:'/images/logo.png',alt:'local'}));
  await mount(h(Provider,null,images));
  assert.equal(requests.length,1);
  for(const img of document.querySelectorAll('img[alt=live]')){assert.equal(img.getAttribute('src'),nextCdn);assert.equal(img.width,30);assert.equal(img.height,20);}
  assert.equal(document.querySelector('img[alt=history]').getAttribute('src'),old);
  assert.equal(document.querySelector('img[alt=local]').getAttribute('src'),'/images/logo.png');
});

test('server-provided aliases produce the same resolved initial image without waiting for a fetch',()=>{
  const html=renderToString(h(Provider,{initialAliases:{'images/1/old.png':next}},h(ManagedImage,{src:old,alt:'initial'})));
  assert.match(html,/new\.webp/);assert.doesNotMatch(html,/old\.png/);
});

test('a hydrated Preview manifest skips its first refresh and uses ETags when the tab regains focus', async () => {
  requests = [];
  const initialEtag = '"initial"';
  const laterEtag = '"later"';
  const alternated = 'https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/1/later.webp';
  const image = () => document.querySelector('img[alt=preview]').getAttribute('src');
  fetchMock = async () => new Response(null, { status: 304, headers: { ETag: initialEtag } });
  await mount(h(React.StrictMode, null, h(Provider, {
    initialAliases: { 'images/1/old.png': next }, initialEtag,
  }, h(ManagedImage, { src: old, alt: 'preview' }))));
  assert.equal(requests.length, 0);
  assert.equal(image(), nextCdn);

  await act(async () => window.dispatchEvent(new window.Event('focus')));
  assert.equal(requests[0][1].headers['If-None-Match'], initialEtag);
  assert.equal(image(), nextCdn);
  fetchMock = async () => new Response(JSON.stringify({ aliases: { 'images/1/old.png': alternated }, variants: {} }), {
    headers: { 'Content-Type': 'application/json', ETag: laterEtag },
  });
  await act(async () => window.dispatchEvent(new window.Event('focus')));
  assert.match(image(), /later\.webp$/);
  fetchMock = async () => new Response(null, { status: 503 });
  await act(async () => window.dispatchEvent(new window.Event('focus')));
  assert.equal(requests[2][1].headers['If-None-Match'], laterEtag);
  assert.match(image(), /later\.webp$/);
});

test('forced refresh after a replacement waits for an older in-flight manifest then loads the latest one',async()=>{
  requests=[];let finish;
  fetchMock=async()=>new Promise(resolve=>{finish=resolve;});
  function Harness(){const refresh=useRefreshImageReplacements();return h('button',{onClick:()=>void refresh(true)},'갱신');}
  await mount(h(Provider,null,h(Harness),h(ManagedImage,{src:old,alt:'race'})));
  await click(button('갱신'));await click(button('갱신'));assert.equal(requests.length,1);
  fetchMock=async()=>json({aliases:{'images/1/old.png':next}});
  await act(async()=>finish(json({aliases:{}})));
  assert.equal(requests.length,2);assert.equal(document.querySelector('img').getAttribute('src'),nextCdn);
});

test('replacement modal matches upload layout and submits without a confirmation checkbox',async()=>{
  requests=[];let revision=7,postCount=0,changed=0,closed=0,submitted;
  fetchMock=async(url,options={})=>{
    if(url==='/api/image/replacements')return json({aliases:{}});
    if(options.method==='POST'){
      postCount++;submitted=options.body;
      if(postCount===1){revision=8;return new Response(JSON.stringify({error:'다른 곳에서 변경되었습니다.'}),{status:409});}
      return json({success:true});
    }
    return json({image:{id:1,name:'원본',url:old,s3_key:'images/1/old.png',revision},variants:[]});
  };
  await mount(h(Provider,null,h(Modal,{imageId:1,onClose:()=>closed++,onChanged:()=>changed++})));
  assert.equal(button('이미지 교체').disabled,true);assert.ok(button('취소'));
  assert.equal(document.querySelector('[role=dialog]').style.width,'520px');
  assert.ok(document.querySelector('label.custum-file-upload .icon svg'));
  assert.ok(document.querySelector('label.custum-file-upload .text'));
  assert.equal(document.querySelector('input[type=checkbox]'),null);
  const drop=new Event('drop',{bubbles:true,cancelable:true});
  Object.defineProperty(drop,'dataTransfer',{value:{files:[new File(['png'],'새그림.png',{type:'image/png'})]}});
  await act(async()=>document.querySelector('label[for]').dispatchEvent(drop));
  assert.match(document.body.textContent,/새그림.png/);assert.equal(document.querySelector('img[alt="교체할 이미지 미리보기"]').getAttribute('src'),'blob:preview');
  assert.ok(document.querySelector('.rd-upload-file .name'));
  assert.equal(button('이미지 교체').disabled,false);
  await click(button('이미지 교체'));
  assert.equal(submitted.get('expectedRevision'),'7');assert.equal(submitted.get('file').name,'새그림.png');
  assert.match(document.querySelector('[role=alert]').textContent,/변경/);assert.equal(button('이미지 교체').disabled,true);assert.equal(closed,0);
  await click(button('최신 상태 다시 불러오기'));assert.equal(document.querySelector('input[type=checkbox]'),null);
  assert.equal(button('이미지 교체').disabled,false);
  await click(button('이미지 교체'));
  assert.equal(submitted.get('expectedRevision'),'8');assert.equal(changed,1);assert.equal(closed,1);
});

test('variant assignment shows separate previews, explicit line breaks and no restoration controls',async()=>{
  requests=[];let submitted,changed=0;
  fetchMock=async(url,options={})=>{
    if(url==='/api/image/replacements')return json({aliases:{'images/1/old.png':next},variants:{}});
    if(options.method==='POST'){submitted=options.body;return json({success:true});}
    return json({image:{id:1,name:'원본',url:next,s3_key:'images/1/new.webp',revision:9},variants:[{style:'3d',name:'3D.png',url:old,s3_key:'images/1/old.png'}]});
  };
  await mount(h(Provider,null,h(Modal,{imageId:1,mode:'assign',onClose(){},onChanged:()=>changed++})));
  assert.equal(document.querySelector('details'),null);assert.doesNotMatch(document.body.textContent,/복원/);
  assert.ok(document.querySelector('[role=dialog] p br'));
  assert.match(document.body.textContent,/아직 할당되지 않았습니다/);
  await click(button('3D · 할당됨'));
  assert.equal(document.querySelector('img[alt="현재 이미지"]').getAttribute('src'),'https://d1y7k8qotewoph.cloudfront.net/images/1/old.png');
  const drop=new Event('drop',{bubbles:true,cancelable:true});
  Object.defineProperty(drop,'dataTransfer',{value:{files:[new File(['png'],'3D.png',{type:'image/png'})]}});
  await act(async()=>document.querySelector('label[for]').dispatchEvent(drop));
  await click(button('이미지 할당'));
  assert.equal(submitted.get('style'),'3d');assert.equal(submitted.get('expectedRevision'),'9');assert.equal(changed,1);
});

test('released mode controls restore preferences and update managed banner assets on selection and storage events',async()=>{
  const Selector=load('app/components/common/ImageStyleSelector.tsx').default;
  const Banner=load('app/components/wiki-render/banner/BannerCardRow.tsx').default;
  const {useImageStyle}=load('app/components/image/ImageReplacementProvider.tsx');
  const vanilla='https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/1/vanilla.png';
  const vanillaCdn='https://d1y7k8qotewoph.cloudfront.net/images/1/vanilla.png';
  const threeD='https://rdwiki.s3.ap-southeast-2.amazonaws.com/images/1/three-d.png';
  const threeDCdn='https://d1y7k8qotewoph.cloudfront.net/images/1/three-d.png';
  fetchMock=async()=>json({aliases:{'images/1/old.png':next},variants:{'images/1/new.webp':{vanilla,'3d':threeD}}});
  window.localStorage.setItem('rdwiki-image-style','vanilla');
  function Harness(){const {setStyle}=useImageStyle();return h('button',{onClick:()=>setStyle('3d')},'직접 모드 변경');}
  const row={columns:1,cards:[{title:'이미지 전환',url:'/wiki?id=355',iconUrl:old,bannerUrl:old}]};
  await mount(h(Provider,null,h(Selector),h(Harness),h(ManagedImage,{src:old,alt:'styled'}),h(Banner,{value:row})));
  const select=label=>document.querySelector(`button[aria-label="${label} 이미지"]`);
  const expectImage=src=>{for(const image of document.querySelectorAll('img'))assert.equal(image.src,src);};
  assert.equal(select('바닐라').getAttribute('aria-pressed'),'true');expectImage(vanillaCdn);
  for(const [label,src] of [['2D',nextCdn],['3D',threeDCdn],['바닐라',vanillaCdn]]){
    await click(select(label));
    assert.equal(document.querySelector('[role=dialog]'),null);
    expectImage(src);assert.equal(select(label).getAttribute('aria-pressed'),'true');
  }
  await act(async()=>window.dispatchEvent(new window.StorageEvent('storage',{key:'rdwiki-image-style',newValue:'3d'})));
  expectImage(threeDCdn);assert.equal(select('3D').getAttribute('aria-pressed'),'true');
  await click(select('2D'));expectImage(nextCdn);
  await click(button('직접 모드 변경'));expectImage(threeDCdn);
  assert.equal(window.localStorage.getItem('rdwiki-image-style'),'3d');
  window.localStorage.clear();
});


test('new banner images use the CDN even when the image registry has no aliases or style assignments', async () => {
  const Banner = load('app/components/wiki-render/banner/BannerCardRow.tsx').default;
  fetchMock = async () => json({ aliases: {}, variants: {} });
  window.localStorage.clear();
  const row = { columns: 1, cards: [{ title: '원본 이미지', url: '/wiki?id=355', iconUrl: old, bannerUrl: next }] };
  await mount(h(Provider, null, h(Banner, { value: row })));
  const images = [...document.querySelectorAll('img')];
  assert.equal(images.length, 2);
  assert.deepEqual(images.map(img => img.src).sort(), [nextCdn, 'https://d1y7k8qotewoph.cloudfront.net/images/1/old.png'].sort());
});


test('failed registry refresh retains the last successful image mappings',async()=>{
  fetchMock=async()=>json({aliases:{'images/1/old.png':next}});
  function Harness(){const refresh=useRefreshImageReplacements();return h('button',{onClick:()=>void refresh(true)},'실패 갱신');}
  await mount(h(Provider,null,h(Harness),h(ManagedImage,{src:old,alt:'retained'})));
  fetchMock=async()=>new Response('{}',{status:503});
  await click(button('실패 갱신'));
  assert.equal(document.querySelector('img').src,nextCdn);
});

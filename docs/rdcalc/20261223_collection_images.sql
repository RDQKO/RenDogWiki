-- Fill only missing collection images from unique wiki image names.
with aliases(name, target) as (values
 ('각성 유픽 무기 선택권','각성_유픽_선택권'),
 ('각성 레전더리 무기 선택권','각성 레전드 무기 선택권'),
 ('기간제 레전드 선택권 MAX (거래 불가)','기간제_레전드_선택권'),
 ('레전더리 토큰','레전드리_토큰'),
 ('RANDOM BOX','랜덤박스'),
 ('SUPERIOR RANDOM BOX','슈페리얼_랜덤박스'),
 ('DIVINE RANDOM BOX','디바인_랜덤박스'),
 ('LEGENDARY RANDOM BOX','레전드_랜덤박스'),
 ('10% 가속 주문서','룬 가속 주문서 (10%)'),
 ('10% 공격력 주문서','룬 공격력 주문서 (10%)'),
 ('10% 체력 주문서','룬 체력 주문서 (10%)'),
 ('60% 가속 주문서','룬 가속 주문서 (60%)'),
 ('60% 공격력 주문서','룬 공격력 주문서 (60%)'),
 ('60% 체력 주문서','룬 체력 주문서 (60%)'),
 ('상급 약탈의 주문서 II','상급 약탈의 주문서_2'),
 ('상급 영의 주문서 II','상급 영의 주문서_2'),
 ('상급 탐욕의 주문서 II','상급 탐욕의 주문서_2'),
 ('상급 행운의 주문서 II','상급 행운의 주문서_2'),
 ('중급 약탈의 주문서 II','중급 약탈의 주문서_2'),
 ('중급 행운의 주문서 II','중급 행운의 주문서_2')
), candidates as (
 select lower(regexp_replace(regexp_replace(regexp_replace(regexp_replace(name,'\.[a-zA-Z0-9]+$',''),' \(거래 (가능|불가)\)$',''),'^\[봉인\][ _]*',''),'[ _\[\]]','','g')) as key, min(s3_key) as s3_key
 from public.images where s3_key is not null and s3_key <> '' group by 1 having count(distinct s3_key)=1
)
update rdcalc.package x set image='https://rdwiki.s3.ap-southeast-2.amazonaws.com/'||c.s3_key
from candidates c where (x.image is null or x.image='') and c.key=lower(regexp_replace(regexp_replace(regexp_replace((coalesce((select a.target from aliases a where a.name=x.name),x.name)),' \(거래 (가능|불가)\)$',''),'^\[봉인\][ _]*',''),'[ _\[\]]','','g'));

with aliases(name, target) as (values
 ('각성 유픽 무기 선택권','각성_유픽_선택권'),
 ('각성 레전더리 무기 선택권','각성 레전드 무기 선택권'),
 ('기간제 레전드 선택권 MAX (거래 불가)','기간제_레전드_선택권'),
 ('레전더리 토큰','레전드리_토큰'),
 ('RANDOM BOX','랜덤박스'),
 ('SUPERIOR RANDOM BOX','슈페리얼_랜덤박스'),
 ('DIVINE RANDOM BOX','디바인_랜덤박스'),
 ('LEGENDARY RANDOM BOX','레전드_랜덤박스'),
 ('10% 가속 주문서','룬 가속 주문서 (10%)'),
 ('10% 공격력 주문서','룬 공격력 주문서 (10%)'),
 ('10% 체력 주문서','룬 체력 주문서 (10%)'),
 ('60% 가속 주문서','룬 가속 주문서 (60%)'),
 ('60% 공격력 주문서','룬 공격력 주문서 (60%)'),
 ('60% 체력 주문서','룬 체력 주문서 (60%)'),
 ('상급 약탈의 주문서 II','상급 약탈의 주문서_2'),
 ('상급 영의 주문서 II','상급 영의 주문서_2'),
 ('상급 탐욕의 주문서 II','상급 탐욕의 주문서_2'),
 ('상급 행운의 주문서 II','상급 행운의 주문서_2'),
 ('중급 약탈의 주문서 II','중급 약탈의 주문서_2'),
 ('중급 행운의 주문서 II','중급 행운의 주문서_2')
), candidates as (
 select lower(regexp_replace(regexp_replace(regexp_replace(regexp_replace(name,'\.[a-zA-Z0-9]+$',''),' \(거래 (가능|불가)\)$',''),'^\[봉인\][ _]*',''),'[ _\[\]]','','g')) as key, min(s3_key) as s3_key
 from public.images where s3_key is not null and s3_key <> '' group by 1 having count(distinct s3_key)=1
)
update rdcalc.package_item x set image='https://rdwiki.s3.ap-southeast-2.amazonaws.com/'||c.s3_key
from candidates c where (x.image is null or x.image='') and c.key=lower(regexp_replace(regexp_replace(regexp_replace((coalesce((select a.target from aliases a where a.name=x.name),x.name)),' \(거래 (가능|불가)\)$',''),'^\[봉인\][ _]*',''),'[ _\[\]]','','g'));

with aliases(name, target) as (values
 ('각성 유픽 무기 선택권','각성_유픽_선택권'),
 ('각성 레전더리 무기 선택권','각성 레전드 무기 선택권'),
 ('기간제 레전드 선택권 MAX (거래 불가)','기간제_레전드_선택권'),
 ('레전더리 토큰','레전드리_토큰'),
 ('RANDOM BOX','랜덤박스'),
 ('SUPERIOR RANDOM BOX','슈페리얼_랜덤박스'),
 ('DIVINE RANDOM BOX','디바인_랜덤박스'),
 ('LEGENDARY RANDOM BOX','레전드_랜덤박스'),
 ('10% 가속 주문서','룬 가속 주문서 (10%)'),
 ('10% 공격력 주문서','룬 공격력 주문서 (10%)'),
 ('10% 체력 주문서','룬 체력 주문서 (10%)'),
 ('60% 가속 주문서','룬 가속 주문서 (60%)'),
 ('60% 공격력 주문서','룬 공격력 주문서 (60%)'),
 ('60% 체력 주문서','룬 체력 주문서 (60%)'),
 ('상급 약탈의 주문서 II','상급 약탈의 주문서_2'),
 ('상급 영의 주문서 II','상급 영의 주문서_2'),
 ('상급 탐욕의 주문서 II','상급 탐욕의 주문서_2'),
 ('상급 행운의 주문서 II','상급 행운의 주문서_2'),
 ('중급 약탈의 주문서 II','중급 약탈의 주문서_2'),
 ('중급 행운의 주문서 II','중급 행운의 주문서_2')
), candidates as (
 select lower(regexp_replace(regexp_replace(regexp_replace(regexp_replace(name,'\.[a-zA-Z0-9]+$',''),' \(거래 (가능|불가)\)$',''),'^\[봉인\][ _]*',''),'[ _\[\]]','','g')) as key, min(s3_key) as s3_key
 from public.images where s3_key is not null and s3_key <> '' group by 1 having count(distinct s3_key)=1
)
update rdcalc.box x set image='https://rdwiki.s3.ap-southeast-2.amazonaws.com/'||c.s3_key
from candidates c where (x.image is null or x.image='') and c.key=lower(regexp_replace(regexp_replace(regexp_replace((coalesce((select a.target from aliases a where a.name=x.name),x.name)),' \(거래 (가능|불가)\)$',''),'^\[봉인\][ _]*',''),'[ _\[\]]','','g'));

with aliases(name, target) as (values
 ('각성 유픽 무기 선택권','각성_유픽_선택권'),
 ('각성 레전더리 무기 선택권','각성 레전드 무기 선택권'),
 ('기간제 레전드 선택권 MAX (거래 불가)','기간제_레전드_선택권'),
 ('레전더리 토큰','레전드리_토큰'),
 ('RANDOM BOX','랜덤박스'),
 ('SUPERIOR RANDOM BOX','슈페리얼_랜덤박스'),
 ('DIVINE RANDOM BOX','디바인_랜덤박스'),
 ('LEGENDARY RANDOM BOX','레전드_랜덤박스'),
 ('10% 가속 주문서','룬 가속 주문서 (10%)'),
 ('10% 공격력 주문서','룬 공격력 주문서 (10%)'),
 ('10% 체력 주문서','룬 체력 주문서 (10%)'),
 ('60% 가속 주문서','룬 가속 주문서 (60%)'),
 ('60% 공격력 주문서','룬 공격력 주문서 (60%)'),
 ('60% 체력 주문서','룬 체력 주문서 (60%)'),
 ('상급 약탈의 주문서 II','상급 약탈의 주문서_2'),
 ('상급 영의 주문서 II','상급 영의 주문서_2'),
 ('상급 탐욕의 주문서 II','상급 탐욕의 주문서_2'),
 ('상급 행운의 주문서 II','상급 행운의 주문서_2'),
 ('중급 약탈의 주문서 II','중급 약탈의 주문서_2'),
 ('중급 행운의 주문서 II','중급 행운의 주문서_2')
), candidates as (
 select lower(regexp_replace(regexp_replace(regexp_replace(regexp_replace(name,'\.[a-zA-Z0-9]+$',''),' \(거래 (가능|불가)\)$',''),'^\[봉인\][ _]*',''),'[ _\[\]]','','g')) as key, min(s3_key) as s3_key
 from public.images where s3_key is not null and s3_key <> '' group by 1 having count(distinct s3_key)=1
)
update rdcalc.box_item x set image='https://rdwiki.s3.ap-southeast-2.amazonaws.com/'||c.s3_key
from candidates c where (x.image is null or x.image='') and c.key=lower(regexp_replace(regexp_replace(regexp_replace((coalesce((select a.target from aliases a where a.name=x.name),x.name)),' \(거래 (가능|불가)\)$',''),'^\[봉인\][ _]*',''),'[ _\[\]]','','g'));

update rdcalc.catalog_revision set revision=revision+1;
comment on table rdcalc.catalog is 'Legacy JSON backup retained for rollback; current RDCalc uses package/box tables.';
comment on column rdcalc.item.quote is 'Legacy price snapshot retained for rollback; current RDCalc reads public.price_items directly.';
comment on column rdcalc.item.quoted_at is 'Legacy price snapshot timestamp; not used by current RDCalc.';

